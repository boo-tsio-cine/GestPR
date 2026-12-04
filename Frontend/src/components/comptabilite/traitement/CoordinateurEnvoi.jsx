import { useEffect, useState } from "react";
import api from "../../../services/api";

const formatAr = (n) => `${Math.round(Number(n)).toLocaleString("fr-FR")} Ar`;

// Étape "Agent Coordinateur" avant l'envoi : recommande le valideur dont le plafond couvre le montant.
// Seul le valideur choisi recevra le dossier et le mail.
export default function CoordinateurEnvoi({ montant, onConfirm, onAnnuler }) {
  const [reco, setReco] = useState(null);
  const [choisi, setChoisi] = useState(null);
  const [erreur, setErreur] = useState(null);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const { data } = await api.post("/agents/coordinateur/recommandation-montant", { montant });
        if (annule) return;
        setReco(data);
        const r = data.valideurs.find((v) => v.recommande);
        setChoisi(r ? r.id : null);
      } catch {
        if (!annule) setErreur("Impossible de joindre l'Agent Coordinateur.");
      }
    })();
    return () => { annule = true; };
  }, [montant]);

  const recommande = reco?.valideurs.find((v) => v.recommande);
  const nomChoisi = reco?.valideurs.find((v) => v.id === choisi)?.nom;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", zIndex: 2000, overflowY: "auto", padding: 24 }}>
      <div style={{ maxWidth: 900, margin: "0 auto", background: "#fff", borderRadius: 14, padding: 24, boxShadow: "0 10px 40px rgba(0,0,0,.3)" }}>
        <h5 className="mb-1">🧭 Agent Coordinateur — Choix du valideur</h5>
        <p className="text-muted small mb-3">
          Montant du dossier : <strong>{formatAr(montant)}</strong>. Seuls les valideurs actifs dont le plafond couvre ce montant
          sont éligibles ; le dossier et le mail ne partiront qu'au valideur choisi.
        </p>

        {erreur && <div className="alert alert-danger py-2">{erreur}</div>}
        {!reco && !erreur && <div className="text-muted">Analyse en cours…</div>}

        {reco && (
          <>
            <div className="table-responsive">
              <table className="table align-middle mb-2">
                <thead>
                  <tr className="small text-muted">
                    <th></th><th>Valideur</th><th>Plafond</th><th>Charge</th><th>Délai</th><th style={{ width: 130 }}>Score</th><th>Analyse</th>
                  </tr>
                </thead>
                <tbody>
                  {reco.valideurs.map((v) => (
                    <tr key={v.id} style={{ background: v.recommande ? "#f0fdf4" : undefined, opacity: v.eligible ? 1 : 0.55 }}>
                      <td>
                        <input type="radio" name="valideur-envoi" disabled={!v.eligible}
                               checked={choisi === v.id} onChange={() => setChoisi(v.id)} />
                      </td>
                      <td>
                        <strong>{v.nom}</strong>
                        {v.recommande && <div className="small text-success fw-semibold">✓ Recommandé</div>}
                        {!v.eligible && <div className="small text-danger">Non éligible</div>}
                      </td>
                      <td className="small">{v.plafond == null ? "—" : formatAr(v.plafond)}</td>
                      <td className="small">{v.charge} dossier(s)</td>
                      <td className="small">
                        {v.delaiPrevuJours != null ? `${v.delaiPrevuJours} j prévu` : v.delaiMoyenHistoriqueJours != null ? `${v.delaiMoyenHistoriqueJours} j observé` : "—"}
                      </td>
                      <td className="small">
                        <div style={{ height: 8, background: "#e5e7eb", borderRadius: 999, overflow: "hidden" }}>
                          <div style={{ width: `${v.score}%`, height: "100%", background: v.recommande ? "#16a34a" : "#6366f1" }} />
                        </div>
                        {v.score}
                      </td>
                      <td className="small text-muted">{v.motif}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!recommande && (
              <div className="alert alert-warning py-2">
                Aucun valideur éligible pour ce montant. Relevez le plafond d'un valideur dans la page « Agent Coordinateur ».
              </div>
            )}
          </>
        )}

        <div className="d-flex justify-content-end gap-2 mt-3">
          <button className="btn btn-outline-secondary" onClick={onAnnuler}>Annuler</button>
          <button className="btn btn-success" disabled={!choisi} onClick={() => onConfirm(choisi)}>
            {nomChoisi ? `🚀 Envoyer à ${nomChoisi}` : "🚀 Envoyer"}
          </button>
        </div>
      </div>
    </div>
  );
}