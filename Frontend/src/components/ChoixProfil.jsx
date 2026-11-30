import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { authService } from "../services/api";

export const ACCUEIL_PAR_ROLE = {
  Admin: "/home@admin",
  Demandeur: "/home@demandeur",
  Validateur: "/home@validateur",
  "Comptabilité": "/home@comptabilite",
};

const PROFILS = [
  { slug: "demandeur", label: "Demandeur", icone: "📝", description: "Saisir une demande de prix de revient" },
  { slug: "comptabilite", label: "Comptabilité", icone: "🧮", description: "Traiter les demandes et calculer les prix" },
  { slug: "validateur", label: "Validateur", icone: "✅", description: "Valider ou rejeter les demandes" },
];

// Page d'accueil du mode démo : un bouton par profil, sans mot de passe
export default function ChoixProfil() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [enCours, setEnCours] = useState(null);

  const choisir = async (slug) => {
    setEnCours(slug);
    try {
      // Récupère l'utilisateur de ce rôle en base (Id, nom, prénom, mail, site...)
      const { data } = await authService.connexionDemo(slug);
      login(data);
      navigate(ACCUEIL_PAR_ROLE[data.role || data.Role] ?? "/", { replace: true });
    } catch {
      // le message d'erreur est déjà affiché par l'intercepteur d'api.js
    } finally {
      setEnCours(null);
    }
  };

  return (
    <div className="d-flex min-vh-100 align-items-center justify-content-center bg-light px-3">
      <div className="text-center" style={{ maxWidth: 820, width: "100%" }}>
        <img src="/image/OIP(1).jfif" alt="logo_star" style={{ height: 72 }} className="mb-3" />
        <h1 className="fw-bold text-danger mb-1">GestPR</h1>
        <p className="text-muted mb-4">Gestion des prix de revient — choisissez votre profil</p>

        <div className="row g-3">
          {PROFILS.map((p) => (
            <div className="col-md-4" key={p.slug}>
              <button
                type="button"
                className="card shadow-sm w-100 h-100 p-4 border-0"
                style={{ borderRadius: 15, cursor: "pointer" }}
                disabled={enCours !== null}
                onClick={() => choisir(p.slug)}
              >
                <div style={{ fontSize: 40 }}>{p.icone}</div>
                <h4 className="mt-2 mb-1">{p.label}</h4>
                <p className="text-muted small mb-3">{p.description}</p>
                <span className="btn btn-danger w-100">
                  {enCours === p.slug ? "Connexion..." : `Entrer en tant que ${p.label}`}
                </span>
              </button>
            </div>
          ))}
        </div>

        <p className="text-muted small mt-4 mb-0">Mode démonstration : connexion sans mot de passe.</p>
      </div>
    </div>
  );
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