import { useState } from "react";
import api from "../services/api";

const OFFRES_INITIALES = [
  { fournisseur: "SACOFRINA", prixUnitaire: 5800, delaiLivraisonJours: 15 },
  { fournisseur: "GASYNET IMPORT", prixUnitaire: 6900, delaiLivraisonJours: 10 },
  { fournisseur: "NOUVEAU_FOURNISSEUR", prixUnitaire: 8500, delaiLivraisonJours: 30 },
];

const formatAr = (n) => `${Number(n).toLocaleString("fr-FR")} Ar`;

const STYLE_RISQUE = {
  "Élevé": { pill: { background: "#fee2e2", color: "#b91c1c", border: "1px solid #fecaca" }, barre: "#dc2626" },
  Moyen: { pill: { background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a" }, barre: "#f59e0b" },
  Faible: { pill: { background: "#dcfce7", color: "#166534", border: "1px solid #bbf7d0" }, barre: "#16a34a" },
};

const carte = { border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff", padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,.06)" };
const pillBase = { display: "inline-block", padding: "2px 12px", borderRadius: 999, fontSize: 13, fontWeight: 600 };

export default function AgentsDecision() {
  const [designation, setDesignation] = useState("");
  const [prixMoyen, setPrixMoyen] = useState("");
  const [offres, setOffres] = useState(OFFRES_INITIALES);
  const [resultat, setResultat] = useState(null);
  const [choisi, setChoisi] = useState(null); // fournisseur dont on affiche l'évaluation
  const [loading, setLoading] = useState(false);
  const [erreur, setErreur] = useState(null);

  const maj = (i, champ, valeur) =>
    setOffres((prev) => prev.map((o, idx) => (idx === i ? { ...o, [champ]: valeur } : o)));
  const ajouter = () => setOffres((p) => [...p, { fournisseur: "", prixUnitaire: "", delaiLivraisonJours: "" }]);
  const supprimer = (i) => setOffres((p) => p.filter((_, idx) => idx !== i));

  const analyser = async () => {
    setErreur(null);
    setResultat(null);

    const invalide = offres.some(
      (o) => !o.fournisseur.trim() || Number(o.prixUnitaire) <= 0 || Number(o.delaiLivraisonJours) <= 0
    );
    if (offres.length === 0 || invalide) {
      setErreur("Chaque offre doit avoir un fournisseur, un prix et un délai supérieurs à 0.");
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post("/agents/analyser-offres", {
        designation: designation.trim() || null,
        prixMoyenHistorique: Number(prixMoyen) > 0 ? Number(prixMoyen) : null,
        offres: offres.map((o) => ({
          fournisseur: o.fournisseur.trim(),
          prixUnitaire: Number(o.prixUnitaire),
          delaiLivraisonJours: Number(o.delaiLivraisonJours),
        })),
      });
      setResultat(data);
      setChoisi(data.classement.find((o) => o.estRecommandee)?.fournisseur ?? null);
    } catch (e) {
      setErreur(e.response?.data?.message ?? "Erreur lors de l'analyse des offres.");
    } finally {
      setLoading(false);
    }
  };

  const classement = resultat?.classement ?? [];
  const offreChoisie = classement.find((o) => o.fournisseur === choisi);
  const risque = offreChoisie?.risque;
  const styleRisque = STYLE_RISQUE[risque?.niveauRisque] ?? STYLE_RISQUE.Faible;

  return (
    <div className="container my-4" style={{ maxWidth: 960 }}>
      {/* ---------- Saisie des offres ---------- */}
      <div style={{ ...carte, marginBottom: 24 }}>
        <h5 className="mb-1">Comparaison des offres fournisseurs</h5>
        <p className="text-muted small">
          Saisissez les offres reçues pour un même article. L'Agent Négociateur les classe ; l'Agent Contrôleur
          évalue le risque de chacune à partir de l'historique du système.
        </p>

        <div className="row g-2 mb-3">
          <div className="col-md-7">
            <label className="form-label small mb-1">Désignation de l'article</label>
            <input className="form-control form-control-sm" value={designation}
                   onChange={(e) => setDesignation(e.target.value)} placeholder="Ex : CD-BIA — Couvercle" />
          </div>
          <div className="col-md-5">
            <label className="form-label small mb-1">Prix moyen historique (Ar) — vide = calculé automatiquement</label>
            <input type="number" min="0" className="form-control form-control-sm" value={prixMoyen}
                   onChange={(e) => setPrixMoyen(e.target.value)} placeholder="Auto" />
          </div>
        </div>

        <div className="table-responsive">
          <table className="table align-middle mb-2">
            <thead>
              <tr className="small text-muted">
                <th>Fournisseur</th>
                <th style={{ width: 160 }}>Prix unitaire (Ar)</th>
                <th style={{ width: 150 }}>Délai annoncé (j)</th>
                <th style={{ width: 50 }}></th>
              </tr>
            </thead>
            <tbody>
              {offres.map((o, i) => (
                <tr key={i}>
                  <td><input className="form-control form-control-sm" value={o.fournisseur}
                             onChange={(e) => maj(i, "fournisseur", e.target.value)} /></td>
                  <td><input type="number" min="0" className="form-control form-control-sm" value={o.prixUnitaire}
                             onChange={(e) => maj(i, "prixUnitaire", e.target.value)} /></td>
                  <td><input type="number" min="0" className="form-control form-control-sm" value={o.delaiLivraisonJours}
                             onChange={(e) => maj(i, "delaiLivraisonJours", e.target.value)} /></td>
                  <td><button type="button" className="btn btn-outline-danger btn-sm" onClick={() => supprimer(i)}
                              disabled={offres.length <= 1} title="Supprimer cette offre">×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="d-flex gap-2">
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={ajouter}>+ Ajouter une offre</button>
          <button type="button" className="btn btn-primary ms-auto" onClick={analyser} disabled={loading}>
            {loading ? "Analyse en cours..." : "Analyser les offres"}
          </button>
        </div>
        {erreur && <div className="alert alert-danger mt-3 mb-0 py-2">{erreur}</div>}
      </div>

      {/* ---------- Agent Contrôleur ---------- */}
      {risque && offreChoisie && (
        <div style={{ ...carte, marginBottom: 24 }}>
          <h6 className="mb-3">🛡️ <strong>Agent Contrôleur</strong> — Évaluation du risque</h6>

          <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 16 }}>
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
              <div>
                <div className="fw-bold">{designation.trim() || "Article"} — {offreChoisie.fournisseur}</div>
                <div className="text-muted small">
                  Prix unitaire : {formatAr(offreChoisie.prixUnitaire)} · Délai annoncé : {offreChoisie.delaiLivraisonJours} jours
                  {resultat.prixMoyenHistorique > 0 && (
                    <> · Prix moyen historique : {formatAr(resultat.prixMoyenHistorique)}
                      {resultat.sourcePrixMoyen === "historique" ? " (calculé)" : ""}</>
                  )}
                </div>
              </div>
              <span style={{ ...pillBase, ...styleRisque.pill }}>● Risque {risque.niveauRisque.toLowerCase()}</span>
            </div>

            <div className="d-flex align-items-center gap-2 my-3">
              <div style={{ flex: 1, height: 10, background: "#e5e7eb", borderRadius: 999, overflow: "hidden" }}>
                <div style={{ width: `${(risque.score / risque.scoreMax) * 100}%`, height: "100%", background: styleRisque.barre }} />
              </div>
              <span className="small text-muted">score {risque.score} / {risque.scoreMax}</span>
            </div>

            {risque.motifs.length > 0 ? (
              <ul className="list-unstyled mb-0">
                {risque.motifs.map((m, i) => <li key={i} className="mb-1">⚠️ {m}</li>)}
              </ul>
            ) : (
              <div className="text-success">✓ Aucun motif de risque détecté pour cette offre.</div>
            )}
          </div>
        </div>
      )}

      {/* ---------- Agent Négociateur ---------- */}
      {resultat && (
        <div style={carte}>
          <h6 className="mb-3">
            🤝 <strong>Agent Négociateur</strong> — Comparaison des offres{" "}
            <span className="badge bg-light text-primary border">{classement.length} fournisseurs</span>
          </h6>

          <div className="table-responsive">
            <table className="table align-middle mb-2">
              <thead>
                <tr className="small text-muted text-uppercase">
                  <th>Fournisseur</th><th>Prix unitaire</th><th>Délai</th><th>Risque</th><th>Score global</th>
                </tr>
              </thead>
              <tbody>
                {classement.map((o) => {
                  const sr = STYLE_RISQUE[o.risque?.niveauRisque] ?? STYLE_RISQUE.Faible;
                  const ajuste = Number(o.delaiEffectifJours) !== Number(o.delaiLivraisonJours);
                  return (
                    <tr key={o.fournisseur} onClick={() => setChoisi(o.fournisseur)}
                        style={{ cursor: "pointer", background: o.estRecommandee ? "#f0fdf4" : undefined,
                                 outline: o.fournisseur === choisi ? "2px solid #93c5fd" : "none" }}>
                      <td>
                        <strong>{o.fournisseur}</strong>
                        <div className="small text-muted">
                          Historique : {o.nbCommandes > 0 ? `${o.nbCommandes} commande${o.nbCommandes > 1 ? "s" : ""}` : "aucune"}
                        </div>
                        {o.estRecommandee && <div className="small text-success fw-semibold">✓ Offre recommandée</div>}
                      </td>
                      <td>{formatAr(o.prixUnitaire)}</td>
                      <td>
                        <strong>{o.delaiEffectifJours} j</strong>
                        {ajuste && <div className="small text-muted">annoncé : {o.delaiLivraisonJours} j</div>}
                      </td>
                      <td><span style={{ ...pillBase, ...sr.pill }}>{o.risque?.niveauRisque}</span></td>
                      <td>
                        <span style={{ ...pillBase, background: o.estRecommandee ? "#dcfce7" : "#e0e7ff",
                                       color: o.estRecommandee ? "#166534" : "#3730a3" }}>
                          {Number(o.scoreGlobal).toFixed(2)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <small className="text-muted d-block">
            ■ Score = 70 % prix + 30 % délai, ramenés sur 100 par rapport à la meilleure offre. Le délai pris en compte est
            le délai réel moyen si le fournisseur a au moins 3 livraisons confirmées, sinon le délai annoncé.
          </small>
          <small className="text-muted d-block mt-1">Cliquez sur une ligne pour afficher l'évaluation du risque de cette offre.</small>
        </div>
      )}
    </div>
  );
}