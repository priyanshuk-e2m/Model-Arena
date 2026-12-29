import { useState } from "react";
import { clearToken, getToken } from "./api/client";
import AuthGate from "./components/AuthGate";
import ArenaPage from "./pages/ArenaPage";
import LeaderboardPage from "./pages/LeaderboardPage";
import NewTaskPage from "./pages/NewTaskPage";

const TABS = [
  { id: "arena", label: "Bench" },
  { id: "leaderboard", label: "Board" },
  { id: "new-task", label: "New task" },
];

export default function App() {
  const [tab, setTab] = useState("arena");
  const [isAuthed, setIsAuthed] = useState(Boolean(getToken()));

  function handleLogout() {
    clearToken();
    setIsAuthed(false);
  }

  if (!isAuthed) {
    return <AuthGate onSuccess={() => setIsAuthed(true)} />;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <span className="wordmark">Model Arena</span>
        <nav className="nav" aria-label="Sections">
          {TABS.map((item) => (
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
        <button className="nav-link" onClick={handleLogout}>
          Sign out
        </button>
      </header>

      <main>
        {tab === "arena" && <ArenaPage onRequireAuth={handleLogout} />}
        {tab === "leaderboard" && <LeaderboardPage />}
        {tab === "new-task" && (
          <NewTaskPage onCreated={() => setTab("arena")} onRequireAuth={handleLogout} />
        )}
      </main>
    </div>
  );
}
