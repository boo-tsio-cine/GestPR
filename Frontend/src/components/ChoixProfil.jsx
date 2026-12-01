import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { authService, userService } from "../services/api";

export const ACCUEIL_PAR_ROLE = {
  Admin: "/home@admin",
  Demandeur: "/home@demandeur",
  Validateur: "/home@validateur",
  "Comptabilité": "/home@comptabilite",
};

// Id en base : admin = 1, comptabilité = 2, validateur = 3, demandeur = 4
const PROFILS = [
  { slug: "admin", label: "Administrateur", icone: "🛠️", description: "Gérer utilisateurs, fournisseurs, taux" },
  { slug: "comptabilite", label: "Comptabilité", icone: "🧮", description: "Traiter les demandes et calculer les prix" },
  { slug: "validateur", label: "Validateur", icone: "✅", description: "Valider ou rejeter les demandes" },
  { slug: "demandeur", label: "Demandeur", icone: "📝", description: "Saisir une demande de prix de revient" },
];

// Page d'accueil du mode démo : un lien par profil, sans mot de passe
export default function ChoixProfil() {
  const navigate = useNavigate();
  const [utilisateurs, setUtilisateurs] = useState([]);
  const [choix, setChoix] = useState("");

  // Liste de tous les utilisateurs de la base, pour entrer avec n'importe quel Id
  useEffect(() => {
    userService.getAll().then(({ data }) => setUtilisateurs(Array.isArray(data) ? data : [])).catch(() => {});
  }, []);

  return (
    <div className="d-flex min-vh-100 align-items-center justify-content-center bg-light px-3">
      <div className="text-center" style={{ maxWidth: 960, width: "100%" }}>
        <img src="/image/OIP(1).jfif" alt="logo_star" style={{ height: 72 }} className="mb-3" />
        <h1 className="fw-bold text-danger mb-1">GestPR</h1>
        <p className="text-muted mb-4">Gestion des prix de revient — choisissez votre profil</p>

        {/* <div className="row g-3">
          {PROFILS.map((p) => (
            <div className="col-6 col-lg-3" key={p.slug}>
              <Link to={`/demo/${p.slug}`} className="card shadow-sm h-100 p-4 border-0 text-decoration-none text-dark"
                    style={{ borderRadius: 15 }}>
                <div style={{ fontSize: 40 }}>{p.icone}</div>
                <h5 className="mt-2 mb-1">{p.label}</h5>
                <p className="text-muted small mb-3">{p.description}</p>
                <span className="btn btn-danger w-100 mt-auto" style={{ borderRadius: 10, fontWeight: 600 }}>Entrer</span>
              </Link>
            </div>
          ))}
        </div> */}

        <div className="card shadow-sm border-0 mt-4 p-3" style={{ borderRadius: 15 }}>
          <h6 className="mb-2">Ou entrer avec un autre utilisateur de la base</h6>
          <div className="d-flex gap-2">
            <select className="form-select" value={choix} onChange={(e) => setChoix(e.target.value)}>
              <option value="">— Choisir un utilisateur —</option>
              {utilisateurs.map((u) => (
                <option key={u.id} value={u.id}>
                  #{u.id} · {[u.prenom, u.nom].filter(Boolean).join(" ")} ({u.role})
                </option>
              ))}
            </select>
            <button className="btn btn-danger" disabled={!choix} onClick={() => navigate(`/demo/${choix}`)}>Entrer</button>
          </div>
          <p className="text-muted small mt-2 mb-0">
            {/* Astuce : tu peux aussi saisir directement <code>/demo/&lt;Id&gt;</code> dans l'adresse (ex. <code>/demo/12</code>).  */}
          </p>
        </div>

        {/* igaig */}

        <p className="text-muted small mt-4 mb-0">Mode démonstration : accès direct, sans mot de passe.</p>
      </div>
    </div>
  );
}

// Route /demo/:profil : charge l'utilisateur (par son Id en base) puis ouvre sa page
export function DemoLien() {
  const { profil } = useParams();
  const { login } = useAuth();
  const navigate = useNavigate();
  const deja = useRef(false);
  const [erreur, setErreur] = useState(null);

  useEffect(() => {
    if (deja.current) return;
    deja.current = true;

    if (typeof authService.connexionDemo !== "function") {
      setErreur("api.js ne contient pas authService.connexionDemo : ajoute la ligne dans authService.");
      return;
    }

    authService.connexionDemo(profil)
      .then(({ data }) => {
        const role = data.role || data.Role;
        const id = data.id ?? data.Id;
        if (!ACCUEIL_PAR_ROLE[role]) {
          setErreur(`Rôle « ${role} » inconnu. Rôles attendus : ${Object.keys(ACCUEIL_PAR_ROLE).join(", ")}.`);
          return;
        }
        login(data);
        navigate(`${ACCUEIL_PAR_ROLE[role]}/${id}`, { replace: true });
      })
      .catch((err) => {
        if (!err.response) setErreur("API injoignable (réseau/port). L'API est-elle lancée sur le port attendu par api.js ?");
        else if (err.response.status === 404 && !err.response.data?.message)
          setErreur("404 : le mode démo est désactivé. Ajoute \"Auth\": { \"AllowDemoLogin\": true } dans appsettings.Development.json et relance l'API.");
        else setErreur(`Erreur ${err.response.status} : ${err.response.data?.message || JSON.stringify(err.response.data)}`);
      });
  }, [profil]);

  if (erreur) {
    return (
      <div className="d-flex min-vh-100 align-items-center justify-content-center px-3">
        <div className="text-center" style={{ maxWidth: 560 }}>
          <h4 className="text-danger">Connexion impossible ({profil})</h4>
          <p>{erreur}</p>
          <Link to="/" className="btn btn-outline-danger">Retour</Link>
        </div>
      </div>
    );
  }
  return <div className="d-flex min-vh-100 align-items-center justify-content-center text-muted">Connexion…</div>;
}

// Petit bouton flottant pour revenir au choix du profil
export function BoutonChangerProfil() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const role = user?.role || user?.Role;
  const nom = [user?.prenom || user?.Prenom, user?.nom || user?.Nom].filter(Boolean).join(" ");

  return (
    <div style={{ position: "fixed", right: 16, bottom: 16, zIndex: 2000 }}
         className="d-flex align-items-center gap-2 bg-white border rounded-pill shadow-sm px-3 py-2">
      <span className="small text-muted">{nom || user?.username || user?.Username} · {role}</span>
      <button type="button" className="btn btn-sm btn-outline-danger rounded-pill"
              onClick={() => { logout(); navigate("/", { replace: true }); }}>
        Changer de profil
      </button>
    </div>
  );
}