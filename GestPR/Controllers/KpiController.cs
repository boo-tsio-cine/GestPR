using GestPR.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace GestPR.Controllers
{
    [ApiController]
    [Route("api/kpi")]
    public class KpiController : ControllerBase
    {
        private readonly AppDbContext _db;
        public KpiController(AppDbContext db) => _db = db;

        // GET api/kpi/synthese?slaJours=3
        // slaJours = délai maximal accepté (en jours) entre la transmission au valideur et sa décision.
        [HttpGet("synthese")]
        public async Task<IActionResult> Synthese([FromQuery] double slaJours = 3)
        {
            if (slaJours <= 0) slaJours = 3;
            var maintenant = DateTime.UtcNow;

            var demandes = await _db.Demande
                .Include(d => d.Articles)
                .Select(d => new
                {
                    d.Id,
                    d.Status,
                    d.DateTime,
                    d.DateTransmissionValidation,
                    d.DateValidation,
                    d.ValidateurId,
                    Montant = d.Articles.Sum(a => a.PrixDeRevient)
                })
                .ToListAsync();

            var parStatut = demandes
                .GroupBy(d => d.Status)
                .Select(g => new { statut = g.Key, nb = g.Count() })
                .OrderByDescending(x => x.nb)
                .ToList();

            // Dossiers tranchés avec leur délai réel
            var tranches = demandes
                .Where(d => d.DateValidation != null && d.DateTransmissionValidation != null)
                .Select(d => new { d.Id, d.ValidateurId, Delai = (d.DateValidation!.Value - d.DateTransmissionValidation!.Value).TotalDays })
                .Where(d => d.Delai >= 0)
                .ToList();

            double? delaiMoyen = tranches.Count > 0 ? Math.Round(tranches.Average(t => t.Delai), 1) : null;
            double? tauxSla = tranches.Count > 0
                ? Math.Round(tranches.Count(t => t.Delai <= slaJours) * 100.0 / tranches.Count, 1)
                : null;

            // Dossiers en attente dépassant le SLA
            var enRetard = demandes
                .Where(d => d.Status == "En cours" && d.DateTransmissionValidation != null
                            && (maintenant - d.DateTransmissionValidation.Value).TotalDays > slaJours)
                .Select(d => new
                {
                    id = d.Id,
                    joursAttente = Math.Round((maintenant - d.DateTransmissionValidation!.Value).TotalDays, 1),
                    montant = d.Montant
                })
                .OrderByDescending(d => d.joursAttente)
                .ToList();

            var nbEnCours = demandes.Count(d => d.Status == "En cours");

            // Demandes créées par mois (6 derniers mois)
            var debut = new DateTime(maintenant.Year, maintenant.Month, 1).AddMonths(-5);
            var parMois = Enumerable.Range(0, 6)
                .Select(i => debut.AddMonths(i))
                .Select(m => new
                {
                    mois = m.ToString("MM/yyyy"),
                    nb = demandes.Count(d => d.DateTime.Year == m.Year && d.DateTime.Month == m.Month)
                })
                .ToList();

            // Délai moyen par valideur
            var valideurs = await _db.ApplicationUsers.Where(u => u.Role == "Validateur").ToListAsync();
            var parValideur = valideurs
                .Select(v =>
                {
                    var t = tranches.Where(x => x.ValidateurId == v.Id).ToList();
                    return new
                    {
                        id = v.Id,
                        nom = (($"{v.Prenom} {v.Nom}").Trim() is { Length: > 0 } n) ? n : v.AdUsername,
                        nbDossiers = t.Count,
                        delaiMoyenJours = t.Count > 0 ? (double?)Math.Round(t.Average(x => x.Delai), 1) : null
                    };
                })
                .ToList();

            return Ok(new
            {
                slaJours,
                total = demandes.Count,
                nbEnCours,
                nbTranches = tranches.Count,
                delaiMoyenJours = delaiMoyen,
                tauxDansSla = tauxSla,
                nbEnRetard = enRetard.Count,
                enRetard = enRetard.Take(10),
                parStatut,
                parMois,
                parValideur
            });
        }
    }
}