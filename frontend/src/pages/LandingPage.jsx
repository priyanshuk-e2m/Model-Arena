export default function LandingPage({ onGetStarted }) {
  return (
    <div className="landing-shell">
      <header className="topbar">
        <span className="wordmark">Model Arena</span>
        <button className="btn-quiet" onClick={onGetStarted}>
          Sign in
        </button>
      </header>

      <main className="landing-main">
        <section className="landing-hero">
          <h1>Blind model evaluation for your team.</h1>
          <p className="landing-lead">
            Run prompts across multiple OpenRouter models in parallel, score drafts without bias, and track weighted rankings per agency task.
          </p>
          <div>
            <button className="btn-primary" onClick={onGetStarted}>
              Get started
            </button>
          </div>
        </section>

        <section className="landing-grid" aria-label="Core capabilities">
          <div className="landing-card">
            <h2>Blind A/B/C bench</h2>
            <p className="quiet">
              Responses stream side by side under masked labels until you submit your evaluation.
            </p>
          </div>

          <div className="landing-card">
            <h2>Weighted scoring</h2>
            <p className="quiet">
              Score quality, speed, and cost per 1M tokens—manually or with an automated LLM judge.
            </p>
          </div>

          <div className="landing-card">
            <h2>Task leaderboards</h2>
            <p className="quiet">
              Compare model averages across agency workflows with role-based access to vote history.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
