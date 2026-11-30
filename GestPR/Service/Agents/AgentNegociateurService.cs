using GestPR.Models.Agents;

namespace GestPR.Service.Agents
{
    public class AgentNegociateurService
    {
        public List<OffreComparee> ComparerOffres(List<OffreArticle> offres)
        {
            if (offres == null || offres.Count == 0)
                return new List<OffreComparee>();

            // On compare sur le délai EFFECTIF : délai réel moyen observé si le fournisseur
            // a au moins 3 livraisons confirmées, sinon délai annoncé.
            var prixMin = offres.Min(o => o.PrixUnitaire);
            var delaiMin = offres.Min(o => DelaiEffectif(o));

            var resultats = offres.Select(o =>
            {
                var delai = DelaiEffectif(o);

                // Score composite : 70 % prix, 30 % délai, ramenés sur 100 (meilleure offre = 100)
                var scorePrix = o.PrixUnitaire > 0 ? prixMin / o.PrixUnitaire * 100 : 0;
                var scoreDelai = delaiMin / delai * 100;
                var scoreGlobal = scorePrix * 0.7m + scoreDelai * 0.3m;

                return new OffreComparee
                {
                    Fournisseur = o.Fournisseur,
                    PrixUnitaire = o.PrixUnitaire,
                    DelaiLivraisonJours = o.DelaiLivraisonJours,
                    DelaiEffectifJours = Math.Round(delai, 1),
                    ScoreGlobal = Math.Round(scoreGlobal, 2),
                    FournisseurConnu = o.FournisseurConnu,
                    NbCommandes = o.NbCommandes
                };
            })
            .OrderByDescending(r => r.ScoreGlobal)
            .ThenBy(r => r.PrixUnitaire)
            .ToList();

            resultats[0].EstRecommandee = true;
            return resultats;
        }

        // Jamais 0 : évite la division par zéro si une livraison a eu lieu le jour même
        private static decimal DelaiEffectif(OffreArticle o) =>
            Math.Max(1m, o.HistoriqueDelaiFiable ? o.DelaiMoyenReelJours!.Value : o.DelaiLivraisonJours);
    }
}