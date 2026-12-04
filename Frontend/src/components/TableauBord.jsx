import { useEffect, useState } from "react";
import api from "../services/api";

const carte = { border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff", padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,.06)" };
const formatAr = (n) => `${Math.round(Number(n)).toLocaleString("fr-FR")} Ar`;

function Kpi({ titre, valeur, detail, couleur }) {
  return (
    <div style={{ ...carte, flex: 1, minWidth: 190 }}>
      <div className="text-muted small">{titre}</div>
      <div style={{ fontSize: 34, fontWeight: 700, color: couleur ?? "#111827", lineHeight: 1.2 }}>{valeur}</div>
      {detail && <div className="text-muted small">{detail}</div>}
    </div>
  );
}

export default function TableauBord() {
  const [sla, setSla] = useState(3);
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState(null);

  const charger = async (jours) => {
    setErreur(null);
    try {
      const { data } = await api.get(`/kpi/synthese?slaJours=${jours}`);
      setData(data);
    } catch {
      setErreur("Impossible de charger les indicateurs.");
    }
  };

  useEffect(() => { charger(sla); }, []); // eslint-disable-line

  if (erreur) return <div className="container my-4"><div className="alert alert-danger">{erreur}</div></div>;
  if (!data) return <div className="container my-4 text-muted">Chargement…</div>;

  const maxMois = Math.max(1, ...data.parMois.map((m) => m.nb));
  const couleurSla = data.tauxDansSla == null ? "#6b7280" : data.tauxDansSla >= 80 ? "#16a34a" : data.tauxDansSla >= 50 ? "#f59e0b" : "#dc2626";

  return (
    <div className="container my-4" style={{ maxWidth: 1000 }}>
      <div className="d-flex align-items-center flex-wrap gap-3 mb-3">
        <h4 className="mb-0">Tableau de bord — SLA et indicateurs</h4>
        <div className="ms-auto d-flex align-items-center gap-2">
          <label className="small text-muted mb-0">SLA de validation (jours)</label>
          <input type="number" min="1" className="form-control form-control-sm" style={{ width: 80 }}
                 value={sla} onChange={(e) => setSla(e.target.value)} />
          <button className="btn btn-primary btn-sm" onClick={() => charger(Number(sla) || 3)}>Appliquer</button>
        </div>
      </div>

      <div className="d-flex flex-wrap gap-3 mb-4">
        <Kpi titre="Demandes au total" valeur={data.total} detail={`${data.nbEnCours} en cours de validation`} />
        <Kpi titre="Délai moyen de validation"
             valeur={data.delaiMoyenJours == null ? "—" : `${data.delaiMoyenJours} j`}
             detail={`sur ${data.nbTranches} dossier(s) tranché(s)`} />
        <Kpi titre={`Validés en ≤ ${data.slaJours} j`}
             valeur={data.tauxDansSla == null ? "—" : `${data.tauxDansSla} %`} couleur={couleurSla}
             detail="taux de respect du SLA" />
        <Kpi titre="Dossiers en retard" valeur={data.nbEnRetard}
             couleur={data.nbEnRetard > 0 ? "#dc2626" : "#16a34a"}
             detail={`en attente depuis plus de ${data.slaJours} j`} />
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-6">
          <div style={carte}>
            <h6 className="mb-3">Demandes par mois</h6>
            <div className="d-flex align-items-end gap-2" style={{ height: 160 }}>
              {data.parMois.map((m) => (
                <div key={m.mois} className="text-center" style={{ flex: 1 }}>
                  <div className="small">{m.nb}</div>
                  <div style={{ height: `${(m.nb / maxMois) * 110}px`, minHeight: 2, background: "#6366f1", borderRadius: 4 }} />
                  <div className="small text-muted mt-1">{m.mois}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="col-md-6">
          <div style={carte}>
            <h6 className="mb-3">Répartition par statut</h6>
            <table className="table table-sm mb-0">
              <tbody>
                {data.parStatut.map((s) => (
                  <tr key={s.statut}><td>{s.statut}</td><td className="text-end"><strong>{s.nb}</strong></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-md-6">
          <div style={carte}>
            <h6 className="mb-3">Délai moyen par valideur</h6>
            <table className="table table-sm mb-0">
              <thead><tr className="small text-muted"><th>Valideur</th><th>Dossiers</th><th>Délai moyen</th></tr></thead>
              <tbody>
                {data.parValideur.length === 0 && <tr><td colSpan="3" className="text-muted">Aucun valideur.</td></tr>}
                {data.parValideur.map((v) => (
                  <tr key={v.id}>
                    <td>{v.nom}</td><td>{v.nbDossiers}</td>
                    <td>{v.delaiMoyenJours == null ? "—" : `${v.delaiMoyenJours} j`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="col-md-6">
          <div style={carte}>
            <h6 className="mb-3">Dossiers en retard</h6>
            {data.enRetard.length === 0 ? (
              <div className="text-success">✓ Aucun dossier ne dépasse le SLA.</div>
            ) : (
              <table className="table table-sm mb-0">
                <thead><tr className="small text-muted"><th>Dossier</th><th>Attente</th><th>Montant</th></tr></thead>
                <tbody>
                  {data.enRetard.map((d) => (
                    <tr key={d.id}>
                      <td>DEM-{String(d.id).padStart(3, "0")}</td>
                      <td className="text-danger">{d.joursAttente} j</td>
                      <td>{formatAr(d.montant)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}