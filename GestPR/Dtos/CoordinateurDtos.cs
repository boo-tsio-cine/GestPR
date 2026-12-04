namespace GestPR.Models.Agents
{
    public class DossierEnAttenteDto
    {
        public int Id { get; set; }
        public DateTime Date { get; set; }
        public string Demandeur { get; set; } = "";
        public decimal Montant { get; set; }
        public int NbArticles { get; set; }
        public int? ValidateurAffecteId { get; set; }
        public string? ValidateurAffecte { get; set; }
    }

    public class ValidateurCandidatDto
    {
        public int Id { get; set; }
        public string Nom { get; set; } = "";
        public bool Disponible { get; set; }                     // compte actif
        public decimal? Plafond { get; set; }                    // montant maximal validable
        public bool PlafondSuffisant { get; set; }               // plafond >= montant du dossier
        public bool Eligible { get; set; }                       // disponible ET plafond suffisant
        public int Charge { get; set; }                          // dossiers "En cours" déjà affectés
        public double? DelaiMoyenHistoriqueJours { get; set; }   // délai réel moyen observé
        public double? DelaiPrevuJours { get; set; }             // prédiction du modèle de régression
        public double Score { get; set; }                        // 0 à 100 (0 si non éligible)
        public bool Recommande { get; set; }
        public string Motif { get; set; } = "";
    }

    public class RecommandationDto
    {
        public DossierEnAttenteDto Dossier { get; set; } = new();
        public List<ValidateurCandidatDto> Valideurs { get; set; } = new();
    }

    public class ValidateurPlafondDto
    {
        public int Id { get; set; }
        public string Nom { get; set; } = "";
        public bool Actif { get; set; }
        public decimal? Plafond { get; set; }
    }
}