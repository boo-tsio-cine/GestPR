using GestPR.Models.Agents;
using GestPR.Service.Agents;
using Microsoft.AspNetCore.Mvc;

namespace GestPR.Controllers
{
    [ApiController]
    [Route("api/agents")]
    public class AgentsDecisionController : ControllerBase
    {
        private readonly AgentControleurRisqueService _controleur;
        private readonly AgentNegociateurService _negociateur;
        private readonly Service.Agents.FournisseurFiabiliteService _fiabilite;

        public AgentsDecisionController(
            AgentControleurRisqueService controleur,
            AgentNegociateurService negociateur,
            Service.Agents.FournisseurFiabiliteService fiabilite)
        {
            _controleur = controleur;
            _negociateur = negociateur;
            _fiabilite = fiabilite;
        }

        public record OffreSaisie(string? Fournisseur, decimal PrixUnitaire, int DelaiLivraisonJours);
        public record AnalyseOffresRequest(string? Designation, decimal? PrixMoyenHistorique, List<OffreSaisie>? Offres);

        // ------------------------------------------------------------------
        // Endpoint principal : un seul appel = Agent Négociateur + Agent Contrôleur
        // ------------------------------------------------------------------
        [HttpPost("analyser-offres")]
        public async Task<IActionResult> AnalyserOffres([FromBody] AnalyseOffresRequest req)
        {
            if (req.Offres == null || req.Offres.Count == 0)
                return BadRequest(new { message = "Au moins une offre est nécessaire." });

            if (req.Offres.Any(o => string.IsNullOrWhiteSpace(o.Fournisseur) || o.PrixUnitaire <= 0 || o.DelaiLivraisonJours <= 0))
                return BadRequest(new { message = "Chaque offre doit avoir un fournisseur, un prix et un délai supérieurs à 0." });

            var noms = req.Offres.Select(o => o.Fournisseur!.Trim().ToUpperInvariant()).ToList();
            if (noms.Distinct().Count() != noms.Count)
                return BadRequest(new { message = "Un même fournisseur ne peut apparaître qu'une fois." });

            var offres = req.Offres.Select(o => new OffreArticle
            {
                Fournisseur = o.Fournisseur!.Trim(),
                PrixUnitaire = o.PrixUnitaire,
                DelaiLivraisonJours = o.DelaiLivraisonJours
            }).ToList();

            foreach (var o in offres) await EnrichirAsync(o);

            // Prix moyen : saisi par l'utilisateur, sinon calculé depuis l'historique de l'article
            decimal prixMoyen;
            string sourcePrix;
            if (req.PrixMoyenHistorique is > 0)
            {
                prixMoyen = req.PrixMoyenHistorique.Value;
                sourcePrix = "saisi";
            }
            else
            {
                var calcule = await _fiabilite.GetPrixMoyenHistoriqueAsync(req.Designation);
                prixMoyen = calcule ?? 0;
                sourcePrix = calcule.HasValue ? "historique" : "aucun";
            }

            var classement = _negociateur.ComparerOffres(offres);
            foreach (var c in classement)
            {
                var offre = offres.First(o => o.Fournisseur == c.Fournisseur);
                c.Risque = _controleur.EvaluerRisque(offre, prixMoyen);
            }

            return Ok(new { classement, prixMoyenHistorique = prixMoyen, sourcePrixMoyen = sourcePrix });
        }

        // ------------------------------------------------------------------
        // Anciens endpoints conservés (même contrat qu'avant)
        // ------------------------------------------------------------------
        [HttpPost("evaluer-risque")]
        public async Task<IActionResult> EvaluerRisque([FromBody] OffreArticle offre, [FromQuery] decimal prixMoyenHistorique)
        {
            await EnrichirAsync(offre);   // avant : le fournisseur n'était jamais enrichi ici
            return Ok(_controleur.EvaluerRisque(offre, prixMoyenHistorique));
        }

        [HttpPost("comparer-offres")]
        public async Task<IActionResult> ComparerOffres([FromBody] List<OffreArticle> offres)
        {
            foreach (var o in offres) await EnrichirAsync(o);
            return Ok(_negociateur.ComparerOffres(offres));
        }

        private async Task EnrichirAsync(OffreArticle o)
        {
            var (nb, moy) = await _fiabilite.GetStatsAsync(o.Fournisseur);
            o.NbLivraisonsHistorique = nb;
            o.DelaiMoyenReelJours = moy;
            o.NbCommandes = await _fiabilite.GetNbCommandesAsync(o.Fournisseur);
            o.FournisseurConnu = o.NbCommandes > 0 || nb > 0;
        }
    }
}