namespace GestPR.Models.Agents
{
    public class OffreComparee
    {
        public string Fournisseur { get; set; } = "";
        public decimal PrixUnitaire { get; set; }
        public int DelaiLivraisonJours { get; set; }          // délai annoncé par le fournisseur
        public decimal DelaiEffectifJours { get; set; }       // délai réel moyen si historique fiable, sinon annoncé
        public decimal ScoreGlobal { get; set; }
        public bool EstRecommandee { get; set; }
        public bool FournisseurConnu { get; set; }
        public int NbCommandes { get; set; }
        public ResultatRisque? Risque { get; set; }           // évaluation de l'Agent Contrôleur pour cette offre
    }
}