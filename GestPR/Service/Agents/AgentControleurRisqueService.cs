using GestPR.Models.Agents;
using System.Globalization;

namespace GestPR.Service.Agents
{
    public class AgentControleurRisqueService
    {
        private static readonly CultureInfo Fr = CultureInfo.GetCultureInfo("fr-FR");

        public ResultatRisque EvaluerRisque(OffreArticle offre, decimal prixMoyenHistorique)
        {
            var motifs = new List<string>();
            int score = 0;

            // 1) Écart de prix par rapport à l'historique de l'article (max 2 points)
            if (prixMoyenHistorique > 0)
            {
                var ecart = Math.Abs(offre.PrixUnitaire - prixMoyenHistorique) / prixMoyenHistorique;
                var ecartPct = Math.Round(ecart * 100, 0);
                var moyenne = prixMoyenHistorique.ToString("N0", Fr);

                if (ecart > 0.5m)
                {
                    score += 2;
                    motifs.Add($"Écart de prix de {ecartPct} % par rapport à la moyenne historique sur cet article ({moyenne} Ar)");
                }
                else if (ecart > 0.2m)
                {
                    score += 1;
                    motifs.Add($"Écart de prix modéré de {ecartPct} % par rapport à la moyenne historique ({moyenne} Ar)");
                }
            }

            // 2) Fournisseur sans historique (2 points)
            if (!offre.FournisseurConnu)
            {
                score += 2;
                motifs.Add("Fournisseur sans historique dans le système");
            }

            // 3) Délai incohérent (1 point)
            if (offre.HistoriqueDelaiFiable)
            {
                var reel = offre.DelaiMoyenReelJours!.Value;
                if (reel > offre.DelaiLivraisonJours * 1.5m)
                {
                    score += 1;
                    motifs.Add($"Délai annoncé ({offre.DelaiLivraisonJours} j) très inférieur au délai réel habituel " +
                               $"({reel:0} j sur {offre.NbLivraisonsHistorique} livraisons)");
                }
            }
            else if (offre.DelaiLivraisonJours < 2 || offre.DelaiLivraisonJours > 90)
            {
                score += 1;
                motifs.Add($"Délai de livraison inhabituel ({offre.DelaiLivraisonJours} jours)");
            }

            var niveau = score >= 4 ? "Élevé" : score >= 2 ? "Moyen" : "Faible";

            return new ResultatRisque { NiveauRisque = niveau, Score = score, ScoreMax = 5, Motifs = motifs };
        }
    }
}