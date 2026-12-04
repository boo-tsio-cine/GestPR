import { useEffect, useState } from "react";
import api from "../../services/api";

const formatAr = (n) => `${Math.round(Number(n)).toLocaleString("fr-FR")} Ar`;
const carte = { border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff", padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,.06)" };

export default function AgentCoordinateur() {
  const [dossiers, setDossiers] = useState([]);
  const [valideurs, setValideurs] = useState([]);
  const [plafonds, setPlafonds] = useState({}); // saisie en cours : { idValideur: "texte" }
  const [dossierId, setDossierId] = useState("");
  const [reco, setReco] = useState(null);
  const [choisi, setChoisi] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null); // { type, texte }
  const [journal, setJournal] = useState([]);

  const log = (texte) => setJournal((j) => [{ heure: new Date().toLocaleTimeString("fr-FR"), texte }, ...j]);

  const chargerDossiers = async () => {
    try {
      const { data } = await api.get("/agents/coordinateur/dossiers");
      setDossiers(data);
    } catch {
      setMessage({ type: "danger", texte: "Impossible de charger les dossiers en attente." });
    }
  };

  const chargerValideurs = async () => {
    try {
      const { data } = await api.get("/agents/coordinateur/valideurs");
      setValideurs(data);
      setPlafonds(Object.fromEntries(data.map((v) => [v.id, v.plafond == null ? "" : String(v.plafond)])));
    } catch {
      setMessage({ type: "danger", texte: "Impossible de charger les valideurs." });
    }
  };

  const analyser = async (id) => {
    setReco(null);
    setChoisi(null);
    if (!id) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/agents/coordinateur/recommandation/${id}`);
      setReco(data);
      const r = data.valideurs.find((v) => v.recommande);
      setChoisi(r ? r.id : null);
      log(r
        ? `Dossier ${id} (${formatAr(data.dossier.montant)}) : ${r.nom} recommandé, score ${r.score}/100.`
        : `Dossier ${id} (${formatAr(data.dossier.montant)}) : aucun valideur éligible.`);
    } catch {
      setMessage({ type: "danger", texte: "Erreur lors de l'analyse du dossier." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { chargerDossiers(); chargerValideurs(); }, []);

  const enregistrerPlafond = async (v) => {
    const texte = String(plafonds[v.id] ?? "").trim();
    const valeur = texte === "" ? null : Number(texte);
    if (valeur !== null && (Number.isNaN(valeur) || valeur < 0)) {
      setMessage({ type: "danger", texte: "Le plafond doit être un nombre positif." });
      return;
    }
    try {
      const { data } = await api.put(`/agents/coordinateur/plafond/${v.id}`, { plafond: valeur });
      setMessage({ type: "success", texte: data.message });
      log(data.message);
      await chargerValideurs();
      if (dossierId) await analyser(dossierId);
    } catch (e) {
      setMessage({ type: "danger", texte: e.response?.data?.message ?? "Enregistrement impossible." });
    }
  };

  const affecter = async () => {
    if (!choisi) return;
    setLoading(true);
    try {
      const { data } = await api.post("/agents/coordinateur/affecter", {
        demandeId: Number(dossierId),
        validateurId: choisi,
      });
      setMessage({ type: "success", texte: data.message });
      log(data.message);
      await chargerDossiers();
      await analyser(dossierId);
    } catch (e) {
      setMessage({ type: "danger", texte: e.response?.data?.message ?? "Affectation impossible." });
    } finally {
      setLoading(false);
    }
  };

  const dossier = reco?.dossier;
  const recommande = reco?.valideurs.find((v) => v.recommande);

  return (
    <div className="container my-4" style={{ maxWidth: 1000 }}>
      {/* ---------- Plafonds ---------- */}
      <div style={{ ...carte, marginBottom: 24 }}>
        <h5 className="mb-1">🧭 Agent Coordinateur — Orientation du dossier vers un valideur</h5>
        <p className="text-muted small">
          Un dossier n'est envoyé qu'à un valideur <strong>actif</strong> dont le <strong>plafond financier</strong> couvre
          son montant. Parmi les valideurs éligibles, l'agent recommande le moins chargé et le plus rapide.
        </p>

        <h6 className="mb-2">Plafond financier de chaque valideur</h6>
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0">
            <thead><tr className="small text-muted"><th>Valideur</th><th>Statut</th><th style={{ width: 260 }}>Plafond (Ar)</th><th></th></tr></thead>
            <tbody>
              {valideurs.length === 0 && (
                <tr><td colSpan="4" className="text-muted">Aucun valideur trouvé (rôle « Validateur »).</td></tr>
              )}
              {valideurs.map((v) => (
                <tr key={v.id}>
                  <td><strong>{v.nom}</strong></td>
                  <td className="small">{v.actif ? <span className="text-success">Actif</span> : <span className="text-danger">Inactif</span>}</td>
                  <td>
                    <input type="number" min="0" className="form-control form-control-sm" placeholder="Non défini"
                           value={plafonds[v.id] ?? ""}
                           onChange={(e) => setPlafonds((p) => ({ ...p, [v.id]: e.target.value }))} />
                  </td>
                  <td>
                    <button className="btn btn-outline-primary btn-sm" onClick={() => enregistrerPlafond(v)}>Enregistrer</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---------- Choix du dossier ---------- */}
      <div style={{ ...carte, marginBottom: 24 }}>
        <label className="form-label small mb-1">Dossier en cours de validation</label>
        <select className="form-select" value={dossierId}
                onChange={(e) => { setDossierId(e.target.value); setMessage(null); analyser(e.target.value); }}>
          <option value="">— Choisir un dossier —</option>
          {dossiers.map((d) => (
            <option key={d.id} value={d.id}>
              DEM-{String(d.id).padStart(3, "0")} · {d.demandeur} · {formatAr(d.montant)}
              {d.validateurAffecte ? ` · envoyé à ${d.validateurAffecte}` : ""}
            </option>
          ))}
        </select>
        {dossiers.length === 0 && (
          <div className="text-muted small mt-2">Aucun dossier « En cours » : soumettez d'abord une demande à valider.</div>
        )}
        {message && <div className={`alert alert-${message.type} mt-3 mb-0 py-2`}>{message.texte}</div>}
      </div>

      {loading && <div className="text-muted mb-3">Analyse en cours…</div>}

      {reco && (
        <>
          <div style={{ ...carte, marginBottom: 24 }}>
            <h6 className="mb-3">Dossier DEM-{String(dossier.id).padStart(3, "0")}</h6>
            <div className="row small">
              <div className="col-md-3"><div className="text-muted">Demandeur</div><strong>{dossier.demandeur}</strong></div>
              <div className="col-md-3"><div className="text-muted">Montant (prix de revient)</div><strong>{formatAr(dossier.montant)}</strong></div>
              <div className="col-md-3"><div className="text-muted">Articles</div><strong>{dossier.nbArticles}</strong></div>
              <div className="col-md-3"><div className="text-muted">Soumis le</div><strong>{new Date(dossier.date).toLocaleDateString("fr-FR")}</strong></div>
            </div>
            {dossier.validateurAffecte && (
              <div className="mt-3 small text-success">✓ Déjà envoyé à {dossier.validateurAffecte}</div>
            )}
          </div>

          <div style={{ ...carte, marginBottom: 24 }}>
            <h6 className="mb-3">Valideurs candidats</h6>
            <div className="table-responsive">
              <table className="table align-middle mb-2">
                <thead>
                  <tr className="small text-muted">
                    <th></th><th>Valideur</th><th>Plafond</th><th>Charge</th><th>Délai</th><th style={{ width: 160 }}>Score</th><th>Analyse</th>
                  </tr>
                </thead>
                <tbody>
                  {reco.valideurs.map((v) => (
                    <tr key={v.id} style={{ background: v.recommande ? "#f0fdf4" : undefined, opacity: v.eligible ? 1 : 0.55 }}>
                      <td>
                        <input type="radio" name="valideur" disabled={!v.eligible}
                               checked={choisi === v.id} onChange={() => setChoisi(v.id)} />
                      </td>
                      <td>
                        <strong>{v.nom}</strong>
                        {v.recommande && <div className="small text-success fw-semibold">✓ Recommandé</div>}
                        {!v.eligible && <div className="small text-danger">Non éligible</div>}
                      </td>
                      <td className="small">
                        {v.plafond == null ? "—" : formatAr(v.plafond)}
                        <div className={v.plafondSuffisant ? "text-success" : "text-danger"}>
                          {v.plafondSuffisant ? "couvre le montant" : "ne couvre pas le montant"}
                        </div>
                      </td>
                      <td>{v.charge} dossier(s)</td>
                      <td className="small">
                        {v.delaiPrevuJours != null ? <>prévu : <strong>{v.delaiPrevuJours} j</strong></> : "—"}
                        {v.delaiMoyenHistoriqueJours != null && (
                          <div className="text-muted">observé : {v.delaiMoyenHistoriqueJours} j</div>
                        )}
                      </td>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <div style={{ flex: 1, height: 8, background: "#e5e7eb", borderRadius: 999, overflow: "hidden" }}>
                            <div style={{ width: `${v.score}%`, height: "100%", background: v.recommande ? "#16a34a" : "#6366f1" }} />
                          </div>
                          <span className="small">{v.score}</span>
                        </div>
                      </td>
                      <td className="small text-muted">{v.motif}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <small className="text-muted d-block mb-3">
              Éligible = compte actif + plafond ≥ montant. Score = 40 % charge (moins de dossiers en cours = mieux) + 60 % rapidité
              (comparée au valideur éligible le plus rapide).
            </small>

            {!recommande && (
              <div className="alert alert-warning py-2">
                Aucun valideur éligible pour ce montant. Relevez un plafond ci-dessus pour pouvoir envoyer ce dossier.
              </div>
            )}

            <div className="d-flex gap-2 align-items-center">
              <button className="btn btn-success" disabled={!choisi || loading} onClick={affecter}>
                {recommande && choisi === recommande.id ? "Envoyer au valideur recommandé" : "Envoyer au valideur choisi"}
              </button>
              {recommande && choisi !== recommande.id && (
                <button className="btn btn-outline-secondary btn-sm" onClick={() => setChoisi(recommande.id)}>
                  Revenir à la recommandation
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {journal.length > 0 && (
        <div style={carte}>
          <h6 className="mb-2">Journal de l'agent</h6>
          <ul className="list-unstyled mb-0 small">
            {journal.map((l, i) => (
              <li key={i} className="mb-1"><span className="text-muted">{l.heure}</span> — {l.texte}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}