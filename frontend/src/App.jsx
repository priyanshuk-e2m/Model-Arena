import { useEffect, useState } from "react";
import { apiRequest, clearToken, getToken, getUser, setUser } from "./api/client";
import AuthGate from "./components/AuthGate";
import LogoMark from "./components/LogoMark";
import ArenaPage from "./pages/ArenaPage";
import LandingPage from "./pages/LandingPage";
import LeaderboardPage from "./pages/LeaderboardPage";
import NewTaskPage from "./pages/NewTaskPage";

export default function App() {
  const [tab, setTab] = useState("arena");
  const [isAuthed, setIsAuthed] = useState(Boolean(getToken()));
  const [showAuth, setShowAuth] = useState(false);
  const [user, setUserState] = useState(() => getUser());

  useEffect(() => {
    if (!isAuthed) return;
    apiRequest("/auth/me")
      .then((me) => {
        setUser(me);
        setUserState(me);
      })
      .catch(() => {
        clearToken();
        setIsAuthed(false);
        setUserState(null);
      });
  }, [isAuthed]);

  function handleLogout() {
    clearToken();
    setIsAuthed(false);
    setShowAuth(false);
    setUserState(null);
    setTab("arena");
  }

  if (!isAuthed) {
    if (showAuth) {
      return (
        <AuthGate
          onBack={() => setShowAuth(false)}
          onSuccess={(loggedUser) => {
            setUserState(loggedUser);
            setIsAuthed(true);
            setShowAuth(false);
          }}
        />
      );
    }
    return <LandingPage onGetStarted={() => setShowAuth(true)} />;
  }

  const isAdmin = user?.role === "admin";
  const navItems = [
    { id: "arena", label: "Bench" },
    { id: "leaderboard", label: "Board" },
    ...(isAdmin ? [{ id: "new-task", label: "New task" }] : []),
  ];

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="auth-gate-brand">
          <LogoMark className="brand-logo" />
          <span className="brand-wordmark">Model Arena</span>
        </div>

        <nav className="nav" aria-label="Sections">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav-link ${tab === item.id ? "is-active" : ""}`}
              onClick={() => setTab(item.id)}
              aria-current={tab === item.id ? "page" : undefined}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="navbar-actions">
          <button className="btn-quiet" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      <main className="app-main">
        {tab === "arena" && <ArenaPage onRequireAuth={handleLogout} />}
        {tab === "leaderboard" && <LeaderboardPage user={user} />}
        {tab === "new-task" && isAdmin && (
          <NewTaskPage
            onCreated={() => setTab("arena")}
            onRequireAuth={handleLogout}
          />
        )}
      </main>
    </div>
  );
}
