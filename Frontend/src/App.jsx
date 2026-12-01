import { useEffect, useState, useRef } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { authService } from "./services/api";
import ProtectedRoute from "./components/ProtectedRoute";


import HomeAdmin from "./components/admin/home";
import ListeFournisseur from "./components/admin/fournisseur/ListeFournisseur";
import ListeOrigine from "./components/admin/origine/ListeOrigine";
import ListeTaux from "./components/admin/taux/ListeTaux";
import HistoriqueTaux from "./components/admin/taux/HistoriqueTaux";
import Demandeur from "./components/demandeur/demandeur";
import Welcome from "./components/Welcome";
import ListeUser from "./components/admin/utilisateur/ListeUser"; 
import Comptabilite from "./components/comptabilite/comptabilite";
import { TraitementDemande } from "./components/comptabilite/traitement/traitementDemande";
import DetectionAnomalie from "./components/comptabilite/traitement/DetectionAnomalie";
import Valid from "./components/validateur/valid";
import TraitementAutomatiqueDocument from "./components/comptabilite/traitement/traitementAutomatiqueDocument";
import AgentCoordinateur from "./components/validateur/agentCoordinateur";
import AgentsDecision from "./page/AgentsDecision";
import Login from "./components/auth/login";
import SignupPage from "./components/auth/signup";
import ChoixProfil, { BoutonChangerProfil, DemoLien, ACCUEIL_PAR_ROLE } from "./components/ChoixProfil";

function App() {
  const { user, login} = useAuth();
  // const [loading, setLoading] = useState(!user); 
  const navigate = useNavigate();
  const hasChecked = useRef(false);

  // "password" (maison / démo) ou "windows" (entreprise, LDAP)
  // "demo" (3 boutons, sans mot de passe) | "password" (matricule + mot de passe) | "windows" (entreprise, LDAP)
  const AUTH_MODE = import.meta.env.VITE_AUTH_MODE || "demo";

  // useEffect(() => {
  //   if (hasChecked.current) {
  //     setLoading(false);
  //     return;
  //   }

  //   const tenterSsoWindows = async () => {
  //     hasChecked.current = true;
  //     try {
  //       const response = await authService.connexionAutomatiqueWindows();
        
  //       // 🟢 AJOUTEZ CE LOG ICI POUR VOIR LE CONTENU DANS LA CONSOLE (F12) :
  //       console.log("Réponse brute LDAP reçue par React :", response);

  //       if (response.data) {
  //         login(response.data); 
  //       }
  //     } catch (error) {
  //       console.error("Échec de la récupération LDAP Windows :", error);
  //     } finally {
  //       setLoading(false);
  //     }
  //   };

  //   tenterSsoWindows();
  // }, [ login]);

  // 

  const [loading, setLoading] = useState(AUTH_MODE === "windows" && !user);

  useEffect(() => {
    if (AUTH_MODE !== "windows") return;       // pas de SSO en mode matricule
    if (hasChecked.current) { setLoading(false); return; }

    const tenterSsoWindows = async () => {
      hasChecked.current = true;
      try {
        const response = await authService.connexionAutomatiqueWindows();
        if (response.data) login(response.data);
      } catch (error) {
        console.error("Échec de la récupération LDAP Windows :", error);
      } finally {
        setLoading(false);
      }
    };
    tenterSsoWindows();
  }, [login]);

  if (loading) {
    return (
      <div className="d-flex min-vh-100 align-items-center justify-content-center bg-light">
        <div className="text-center">
          <div className="spinner-border text-danger" role="status"></div>
          <p className="mt-2 text-muted">Authentification Windows STAR...</p>
        </div>
      </div>
    );
  }

  
  return (
    <>
    {AUTH_MODE === "demo" && user && <BoutonChangerProfil />}
    <Routes>
      {/* 🔓 PAGE DE BIENVENUE UNIQUE AU PREMIER CHARGEMENT */}
      {/* <Route path="/" element={<Welcome />} /> */}

      <Route path="/demo/:profil" element={<DemoLien />} />
      <Route path="/" element={
        AUTH_MODE === "demo"
          ? (user ? <Navigate to={ACCUEIL_PAR_ROLE[user.role || user.Role] ?? "/"} replace /> : <ChoixProfil />)
          : (user ? <Welcome /> : <Navigate to="/login" replace />)
      } />
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/signup" element={<SignupPage />} />

      {/* 🔒 ACCÈS ADMINISTRATION */}
      <Route path="/home@admin/:id?" element={<ProtectedRoute roles={["Admin"]}><HomeAdmin /></ProtectedRoute>} />
      <Route path="/utilisateur/ListeUser" element={<ProtectedRoute roles={["Admin"]}><ListeUser /></ProtectedRoute>} />
      <Route path="/fournisseur/ListeFournisseur" element={<ProtectedRoute roles={["Admin"]}><ListeFournisseur /></ProtectedRoute>} />
      <Route path="/origine/ListeOrigine" element={<ProtectedRoute roles={["Admin"]}><ListeOrigine /></ProtectedRoute>} />
      <Route path="/taux/ListeTaux" element={<ProtectedRoute roles={["Admin"]}><ListeTaux /></ProtectedRoute>} />
      <Route path="/taux/Historique" element={<ProtectedRoute roles={["Admin"]}><HistoriqueTaux /></ProtectedRoute>} />

      {/* 🔒 ACCÈS DEMANDEUR */}
      <Route path="/home@demandeur/:id?" element={<ProtectedRoute roles={["Demandeur"]}><Demandeur /></ProtectedRoute>} />

      {/* 🔒 ACCÈS VALIDATEUR ET COMPTABILITÉ (Ajoutez vos composants ici plus tard) */}
      <Route path="/home@validateur/:id?" element={<ProtectedRoute roles={["Validateur"]}><Valid /></ProtectedRoute>} />
      <Route path="/home@comptabilite/:id?" element={<ProtectedRoute roles={["Comptabilité"]}><Comptabilite/></ProtectedRoute>} />
      <Route path="/traiter-demande/:id"  element={<ProtectedRoute roles={["Comptabilité"]}><TraitementDemande/></ProtectedRoute>} />
      <Route path="/traitementautomatique"  element={<ProtectedRoute roles={["Comptabilité"]}><TraitementAutomatiqueDocument/></ProtectedRoute>} />
      <Route path="/detection-anomalie/:designation" element={<ProtectedRoute roles={["Comptabilité"]}><DetectionAnomalie/></ProtectedRoute>} />
      <Route path="/agent-coordinateur" element={<ProtectedRoute roles={["Comptabilité"]}><AgentCoordinateur/></ProtectedRoute>} />
      {/* Si l'URL n'est pas reconnue ou qu'il y a un problème, retour à l'accueil de bienvenue */}
      <Route path="*" element={<Navigate to="/" replace />} />

      <Route path="/agents-decision" element={<ProtectedRoute roles={["Comptabilité"]}><AgentsDecision /></ProtectedRoute>} />
    </Routes>
    </>
  );
}

export default App;