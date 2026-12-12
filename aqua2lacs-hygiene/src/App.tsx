import { useEffect } from "react";
import { dismissNotice, lockIfIdle, noteActivity, useSession, useSync } from "./data/store";
import { AdminDay, AdminHistory, AdminLogin, AdminSheet } from "./screens/admin";
import { AdminSettings, AdminTaskEdit, AdminTasks, AdminTeam, AdminTimes, AdminZones } from "./screens/adminRef";
import { Home, ModeScreen, PinScreen, Recap, Thanks, Today } from "./screens/agent";
import { go, useRoute } from "./ui/router";

function Redirect({ to }: { to: string }) {
  useEffect(() => go(to, true), [to]);
  return null;
}

/** Message important (action refusée, enregistrement impossible…), affiché par-dessus l'écran. */
function Notice() {
  const { notice } = useSync();
  if (!notice) return null;
  return (
    <div className="notice" role="alert">
      <span>{notice}</span>
      <button onClick={dismissNotice}>OK</button>
    </div>
  );
}

/** Sur un appareil partagé : le code est redemandé après 15 minutes sans aucun geste. */
function useIdleLock() {
  useEffect(() => {
    const check = () => {
      if (lockIfIdle()) go("/", true);
    };
    check(); // appli rouverte après une longue pause (le lendemain matin, par exemple)
    noteActivity();
    const onActivity = () => noteActivity();
    const onVisible = () => document.visibilityState === "visible" && check();
    window.addEventListener("pointerdown", onActivity);
    window.addEventListener("keydown", onActivity);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(check, 30_000);
    return () => {
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, []);
}

export function App() {
  useIdleLock();
  return (
    <>
      <Routes />
      <Notice />
    </>
  );
}

function Routes() {
  const [a, b, c] = useRoute();
  const session = useSession();

  if (a === "admin") {
    if (!session.admin) return <AdminLogin />;
    switch (b) {
      case "historique":
        return <AdminHistory />;
      case "fiche":
        return <AdminSheet id={c ?? ""} />;
      case "taches":
        return <AdminTasks />;
      case "tache":
        return <AdminTaskEdit key={c} id={c ?? ""} />;
      case "zones":
        return <AdminZones />;
      case "temps":
        return <AdminTimes />;
      case "equipe":
        return <AdminTeam />;
      case "reglages":
        return <AdminSettings />;
      default:
        return <AdminDay />;
    }
  }

  switch (a) {
    case "pin":
      return <PinScreen key={b} agentId={b ?? ""} />;
    case "jour":
      return <Today />;
    case "mode":
      return <ModeScreen />;
    case "recap":
      return <Recap />;
    case "merci":
      return <Thanks />;
    default:
      // Un agent déjà identifié retrouve directement sa checklist.
      return session.agentId ? <Redirect to="/jour" /> : <Home />;
  }
}
