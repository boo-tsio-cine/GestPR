namespace GestPR.Models.Agents
{
    // Models/Agents/EvaluationRisque.cs
    public class OffreArticle
    {
        public string Fournisseur { get; set; } = "";
        public decimal PrixUnitaire { get; set; }
        public int DelaiLivraisonJours { get; set; }
        public bool FournisseurConnu { get; set; }          // a déjà un historique dans le système
        public int NbCommandes { get; set; }                 // demandes déjà passées avec ce fournisseur
        public int NbLivraisonsHistorique { get; set; }      // livraisons confirmées (avec délai réel)
        public decimal? DelaiMoyenReelJours { get; set; }
        // l'historique du délai n'est jugé fiable qu'à partir de 3 livraisons
        public bool HistoriqueDelaiFiable => NbLivraisonsHistorique >= 3 && DelaiMoyenReelJours.HasValue;
    }

    public class ResultatRisque
    {
        public string NiveauRisque { get; set; } = "Faible";   // "Faible", "Moyen", "Élevé"
        public int Score { get; set; }                           // points de risque cumulés
        public int ScoreMax { get; set; } = 5;                   // 2 (prix) + 2 (fournisseur inconnu) + 1 (délai)
        public List<string> Motifs { get; set; } = new();
    }
}