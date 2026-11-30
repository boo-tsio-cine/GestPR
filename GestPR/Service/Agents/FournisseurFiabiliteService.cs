using GestPR.Data;
using GestPR.Models;
using Microsoft.EntityFrameworkCore;

namespace GestPR.Service.Agents;

public class FournisseurFiabiliteService
{
    private readonly AppDbContext _db;
    public FournisseurFiabiliteService(AppDbContext db) => _db = db;

    // Livraisons confirmées (avec délai réel) : nombre + délai moyen
    public async Task<(int Nb, decimal? DelaiMoyen)> GetStatsAsync(string? fournisseur)
    {
        if (string.IsNullOrWhiteSpace(fournisseur)) return (0, null);

        var delais = await _db.Set<Demande>()
            .Where(d => d.Fournisseur == fournisseur && d.DelaiReelJours != null)
            .Select(d => d.DelaiReelJours!.Value)
            .ToListAsync();

        return delais.Count == 0 ? (0, null) : (delais.Count, (decimal)delais.Average());
    }

    // Nombre de demandes déjà enregistrées avec ce fournisseur
    public async Task<int> GetNbCommandesAsync(string? fournisseur)
    {
        if (string.IsNullOrWhiteSpace(fournisseur)) return 0;
        return await _db.Set<Demande>().CountAsync(d => d.Fournisseur == fournisseur);
    }

    // Prix de revient moyen déjà validé pour cette désignation (null si aucun historique)
    public async Task<decimal?> GetPrixMoyenHistoriqueAsync(string? designation)
    {
        if (string.IsNullOrWhiteSpace(designation)) return null;

        var prix = await _db.Set<Article>()
            .Where(a => a.Designation == designation
                        && a.PrixDeRevient > 0
                        && a.Demande.Status.StartsWith("Valid"))
            .Select(a => a.PrixDeRevient)
            .ToListAsync();

        return prix.Count == 0 ? null : prix.Average();
    }
}