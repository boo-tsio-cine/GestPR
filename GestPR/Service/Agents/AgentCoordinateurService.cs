using GestPR.Data;
using GestPR.Models;
using GestPR.Models.Agents;
using GestPR.Service.MachineLearning;
using Microsoft.EntityFrameworkCore;
using System.Globalization;

namespace GestPR.Service.Agents
{
    // Agent Coordinateur : oriente un dossier vers le valideur approprié.
    //  1) Filtre : compte actif ET plafond financier >= montant du dossier
    //  2) Classement des valideurs éligibles : 40 % charge + 60 % rapidité
    //     (délai prévu par le modèle de régression, sinon moyenne historique réelle)
    public class AgentCoordinateurService
    {
        private const double PoidsCharge = 0.4;
        private const double PoidsDelai = 0.6;
        private static readonly CultureInfo Fr = CultureInfo.GetCultureInfo("fr-FR");

        private readonly AppDbContext _db;
        private readonly DelaiValidationService _delai;

        public AgentCoordinateurService(AppDbContext db, DelaiValidationService delai)
        {
            _db = db;
            _delai = delai;
        }

        private static string NomComplet(ApplicationUser u)
        {
            var nom = $"{u.Prenom} {u.Nom}".Trim();
            return string.IsNullOrWhiteSpace(nom) ? u.AdUsername : nom;
        }

        private static string Ar(decimal v) => v.ToString("N0", Fr) + " Ar";

        // ---------- Dossiers en attente ----------
        public async Task<List<DossierEnAttenteDto>> GetDossiersEnAttenteAsync()
        {
            var demandes = await _db.Demande
                .Include(d => d.Articles)
                .Include(d => d.Demandeur)
                .Include(d => d.Validateur)
                .Where(d => d.Status == "En cours")
                .OrderBy(d => d.DateTime)
                .ToListAsync();

            return demandes.Select(ToDto).ToList();
        }

        private static DossierEnAttenteDto ToDto(Demande d) => new()
        {
            Id = d.Id,
            Date = d.DateTime,
            Demandeur = d.Demandeur == null ? $"Utilisateur {d.DemandeurId}" : NomComplet(d.Demandeur),
            Montant = d.Articles.Sum(a => a.PrixDeRevient),
            NbArticles = d.Articles.Count,
            ValidateurAffecteId = d.ValidateurId,
            ValidateurAffecte = d.Validateur == null ? null : NomComplet(d.Validateur)
        };

        // ---------- Plafonds des valideurs ----------
        public async Task<List<ValidateurPlafondDto>> GetValideursAsync()
        {
            var valideurs = await _db.ApplicationUsers
                .Where(u => u.Role == "Validateur")
                .OrderBy(u => u.Id)
                .ToListAsync();

            return valideurs.Select(v => new ValidateurPlafondDto
            {
                Id = v.Id,
                Nom = NomComplet(v),
                Actif = v.IsActive == 1,
                Plafond = v.PlafondFinancier
            }).ToList();
        }

        public async Task<(bool Ok, string Message)> DefinirPlafondAsync(int validateurId, decimal? plafond)
        {
            if (plafond.HasValue && plafond.Value < 0) return (false, "Le plafond ne peut pas être négatif.");

            var v = await _db.ApplicationUsers.FirstOrDefaultAsync(u => u.Id == validateurId && u.Role == "Validateur");
            if (v == null) return (false, "Valideur introuvable.");

            v.PlafondFinancier = plafond;
            await _db.SaveChangesAsync();
            return (true, plafond.HasValue
                ? $"Plafond de {NomComplet(v)} fixé à {Ar(plafond.Value)}."
                : $"Plafond de {NomComplet(v)} supprimé (non défini).");
        }

        // ---------- Recommandation ----------
        public async Task<RecommandationDto?> RecommanderAsync(int demandeId)
        {
            var demande = await _db.Demande
                .Include(d => d.Articles)
                .Include(d => d.Demandeur)
                .Include(d => d.Validateur)
                .FirstOrDefaultAsync(d => d.Id == demandeId);
            if (demande == null) return null;

            return await ClasserAsync(ToDto(demande), demandeId);
        }

        // Dossier pas encore soumis (aperçu avant envoi) : on ne connaît que son montant
        public async Task<RecommandationDto> RecommanderPourMontantAsync(decimal montant)
        {
            var dossier = new DossierEnAttenteDto { Id = 0, Date = DateTime.UtcNow, Demandeur = "—", Montant = montant, NbArticles = 0 };
            return await ClasserAsync(dossier, 0);
        }

        private async Task<RecommandationDto> ClasserAsync(DossierEnAttenteDto dossier, int demandeId)
        {
            var valideurs = await _db.ApplicationUsers
                .Where(u => u.Role == "Validateur")
                .ToListAsync();

            var enCours = await _db.Demande
                .Where(d => d.Status == "En cours" && d.ValidateurId != null && d.Id != demandeId)
                .GroupBy(d => d.ValidateurId!.Value)
                .Select(g => new { Id = g.Key, Nb = g.Count() })
                .ToListAsync();

            var tranches = await _db.Demande
                .Where(d => d.ValidateurId != null && d.DateValidation != null && d.DateTransmissionValidation != null)
                .Select(d => new { Id = d.ValidateurId!.Value, Debut = d.DateTransmissionValidation!.Value, Fin = d.DateValidation!.Value })
                .ToListAsync();

            var candidats = new List<ValidateurCandidatDto>();
            foreach (var v in valideurs)
            {
                var c = new ValidateurCandidatDto
                {
                    Id = v.Id,
                    Nom = NomComplet(v),
                    Disponible = v.IsActive == 1,
                    Plafond = v.PlafondFinancier,
                    PlafondSuffisant = v.PlafondFinancier.HasValue && v.PlafondFinancier.Value >= dossier.Montant,
                    Charge = enCours.FirstOrDefault(x => x.Id == v.Id)?.Nb ?? 0
                };
                c.Eligible = c.Disponible && c.PlafondSuffisant;

                var delais = tranches.Where(t => t.Id == v.Id).Select(t => (t.Fin - t.Debut).TotalDays).ToList();
                if (delais.Count > 0) c.DelaiMoyenHistoriqueJours = Math.Round(delais.Average(), 1);

                if (c.Eligible)
                {
                    try
                    {
                        var prevu = await _delai.PredireAsync((double)dossier.Montant, v.Id);
                        c.DelaiPrevuJours = Math.Round(Math.Max(prevu, 0), 1);
                    }
                    catch (Exception)
                    {
                        // modèle non entraîné : on se rabat sur l'historique
                    }
                }

                candidats.Add(c);
            }

            double? Ref(ValidateurCandidatDto c) => c.DelaiPrevuJours ?? c.DelaiMoyenHistoriqueJours;

            var delaisConnus = candidats.Where(c => c.Eligible && Ref(c).HasValue && Ref(c)!.Value > 0)
                                        .Select(c => Ref(c)!.Value).ToList();
            double? meilleur = delaisConnus.Count > 0 ? delaisConnus.Min() : null;

            foreach (var c in candidats)
            {
                if (!c.Disponible)
                {
                    c.Score = 0;
                    c.Motif = "Compte inactif : ne peut pas recevoir de dossier.";
                    continue;
                }
                if (!c.Plafond.HasValue)
                {
                    c.Score = 0;
                    c.Motif = "Plafond financier non défini : renseignez-le pour que ce valideur soit éligible.";
                    continue;
                }
                if (!c.PlafondSuffisant)
                {
                    c.Score = 0;
                    c.Motif = $"Plafond insuffisant : {Ar(c.Plafond.Value)} pour un dossier de {Ar(dossier.Montant)}.";
                    continue;
                }

                var scoreCharge = 100.0 / (1 + c.Charge);
                var r = Ref(c);
                double scoreDelai = (r.HasValue && r.Value > 0 && meilleur.HasValue) ? meilleur.Value / r.Value * 100.0 : 50;
                c.Score = Math.Round(PoidsCharge * scoreCharge + PoidsDelai * scoreDelai, 1);

                var morceaux = new List<string>
                {
                    $"plafond suffisant ({Ar(c.Plafond.Value)})",
                    c.Charge == 0 ? "aucun dossier en cours" : $"{c.Charge} dossier(s) en cours"
                };
                if (r.HasValue)
                    morceaux.Add(c.DelaiPrevuJours.HasValue
                        ? $"délai prévu {c.DelaiPrevuJours:0.#} j pour ce montant"
                        : $"délai moyen observé {c.DelaiMoyenHistoriqueJours:0.#} j");
                else
                    morceaux.Add("pas encore d'historique de délai");

                var texte = string.Join(", ", morceaux);
                c.Motif = char.ToUpper(texte[0]) + texte.Substring(1) + ".";
            }

            var meilleurCandidat = candidats.Where(c => c.Eligible).OrderByDescending(c => c.Score).FirstOrDefault();
            if (meilleurCandidat != null) meilleurCandidat.Recommande = true;

            return new RecommandationDto
            {
                Dossier = dossier,
                Valideurs = candidats.OrderByDescending(c => c.Eligible).ThenByDescending(c => c.Score).ThenBy(c => c.Id).ToList()
            };
        }

        // ---------- Affectation ----------
        // On renseigne ValidateurId sur le dossier "En cours". Le champ est réécrit avec le vrai
        // décideur lors de la décision finale ; l'entraînement du modèle ne retient que les dossiers tranchés.
        public async Task<(bool Ok, string Message)> AffecterAsync(int demandeId, int validateurId)
        {
            var demande = await _db.Demande.Include(d => d.Articles).FirstOrDefaultAsync(d => d.Id == demandeId);
            if (demande == null) return (false, "Dossier introuvable.");
            if (demande.Status != "En cours") return (false, "Seul un dossier en cours de validation peut être affecté.");

            var valideur = await _db.ApplicationUsers.FirstOrDefaultAsync(u => u.Id == validateurId && u.Role == "Validateur");
            if (valideur == null) return (false, "Valideur introuvable.");
            if (valideur.IsActive != 1) return (false, "Ce valideur est inactif.");

            var montant = demande.Articles.Sum(a => a.PrixDeRevient);
            if (!valideur.PlafondFinancier.HasValue)
                return (false, $"{NomComplet(valideur)} n'a pas de plafond financier défini.");
            if (valideur.PlafondFinancier.Value < montant)
                return (false, $"Affectation refusée : le plafond de {NomComplet(valideur)} ({Ar(valideur.PlafondFinancier.Value)}) est inférieur au montant du dossier ({Ar(montant)}).");

            demande.ValidateurId = validateurId;
            await _db.SaveChangesAsync();
            return (true, $"Dossier {demandeId} envoyé à {NomComplet(valideur)} (plafond {Ar(valideur.PlafondFinancier.Value)}, montant {Ar(montant)}).");
        }
    }
}