import { useEffect, useRef, useState } from "react";
import LogoMark from "../components/LogoMark";

const REVEAL = "cubic-bezier(0.16, 1, 0.3, 1)";
const LIFT = "cubic-bezier(0.22, 1, 0.36, 1)";

const PREVIEW_TABS = [
  { id: "bench", label: "Bench" },
  { id: "scoring", label: "Scoring" },
  { id: "leaderboard", label: "Leaderboard" },
  { id: "new-task", label: "New task" },
];

const CORE_FEATURES = [
  {
    kicker: "01 · Blind Bench",
    title: "Parallel A/B/C streaming",
    desc: "Run prompts across multiple OpenRouter models at once under masked labels to eliminate brand bias.",
  },
  {
    kicker: "02 · Weighted Scoring",
    title: "Quality, speed & cost",
    desc: "Score drafts manually or with an automated LLM judge using custom α, β, and γ weights before reveal.",
  },
  {
    kicker: "03 · Leaderboards",
    title: "Task-level rankings",
    desc: "Track average model scores per agency workflow with role-based access to individual vote history.",
  },
  {
    kicker: "04 · Admin Studio",
    title: "Custom benchmark tasks",
    desc: "Define default prompts, scoring weights, and model lineups with per-1M token cost tracking.",
  },
];

export default function LandingPage({ onGetStarted }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("bench");
  const s1Ref = useRef(null);
  const s2Ref = useRef(null);

  useEffect(() => {
    document.body.classList.toggle("menu-open", menuOpen);
    return () => document.body.classList.remove("menu-open");
  }, [menuOpen]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    function onResize() {
      if (window.innerWidth > 1024) setMenuOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const reduced =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      root.classList.remove("entrance", "entrance-s2");
      root.classList.add("hero-ready");
      return;
    }

    const D = window.innerWidth <= 680 ? 0.7 : 1;
    const s1Anims = [];
    const s2Anims = [];
    let cancelled = false;

    const track = (list, anim) => {
      if (anim) list.push(anim);
      return anim;
    };

    const animateLift = (list, el, px, dur, delay) => {
      if (!el) return;
      track(
        list,
        el.animate(
          [
            { opacity: 0, transform: `translate3d(0, ${px * D}px, 0)` },
            { opacity: 1, transform: "translate3d(0, 0, 0)" },
          ],
          { duration: dur, delay, easing: LIFT, fill: "both" }
        )
      );
    };

    const animateMaskLine = (list, el, delay) => {
      if (!el) return;
      track(
        list,
        el.animate(
          [
            { opacity: 0, transform: "translate3d(0, 108%, 0)" },
            { opacity: 1, offset: 0.14 },
            { opacity: 1, transform: "translate3d(0, 0, 0)" },
          ],
          { duration: 950, delay, easing: REVEAL, fill: "both" }
        )
      );
    };

    const runSection1 = () => {
      if (cancelled || !s1Ref.current) return;
      const s1 = s1Ref.current;

      const logo = s1.querySelector(".brand-link");
      if (logo) {
        track(
          s1Anims,
          logo.animate(
            [
              { opacity: 0, transform: "scale(0.92)" },
              { opacity: 1, transform: "scale(1)" },
            ],
            { duration: 600, delay: 0, easing: LIFT, fill: "both" }
          )
        );
      }

      s1.querySelectorAll(".nav-links a").forEach((link, idx) => {
        animateLift(s1Anims, link, 10, 500, 100 + idx * 50);
      });

      const burger = s1.querySelector(".burger");
      if (burger && getComputedStyle(burger).display !== "none") {
        animateLift(s1Anims, burger, 10, 500, 160);
      }

      const startBtn = s1.querySelector(".start-free");
      if (startBtn && getComputedStyle(startBtn).display !== "none") {
        animateLift(s1Anims, startBtn, 10, 500, 260);
      }

      s1.querySelectorAll(".hero-title .hl-line").forEach((line, i) => {
        animateMaskLine(s1Anims, line, 200 + i * 90);
      });

      animateLift(s1Anims, s1.querySelector(".hero-subtitle"), 14, 650, 520);

      const shell = s1.querySelector(".composer-shell");
      if (shell) {
        track(
          s1Anims,
          shell.animate(
            [
              {
                opacity: 0,
                transform: `translate3d(0, ${22 * D}px, 0) scale(0.985)`,
              },
              { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
            ],
            { duration: 950, delay: 640, easing: REVEAL, fill: "both" }
          )
        );
      }

      s1.querySelectorAll(".hero-feature-item[data-enter]").forEach((item, idx) => {
        animateLift(s1Anims, item, 10, 550, 760 + idx * 60);
      });

      s1.querySelectorAll(".composer-controls [data-enter]").forEach((ctrl, idx) => {
        animateLift(s1Anims, ctrl, 10, 550, 960 + idx * 55);
      });

      const glow = s1.querySelector(".composer-glow");
      if (glow) {
        track(
          s1Anims,
          glow.animate(
            [
              { opacity: 0, clipPath: "inset(0 40% 0 40%)" },
              { opacity: 0.95, clipPath: "inset(0 0% 0 0%)" },
            ],
            { duration: 800, delay: 940, easing: REVEAL, fill: "both" }
          )
        );
      }

      Promise.all(s1Anims.map((a) => a.finished.catch(() => {}))).then(() => {
        if (cancelled) return;
        root.classList.remove("entrance");
        s1Anims.forEach((a) => {
          try {
            a.cancel();
          } catch {
            // ignore
          }
        });
        root.classList.add("hero-ready");
      });
    };

    const runSection2 = () => {
      if (cancelled || !s2Ref.current) return;
      const s2 = s2Ref.current;

      s2.querySelectorAll(".s2-title .hl-line").forEach((line, i) => {
        animateMaskLine(s2Anims, line, i * 90);
      });

      animateLift(s2Anims, s2.querySelector(".s2-subhead"), 14, 650, 300);

      const panel = s2.querySelector(".panel");
      if (panel) {
        track(
          s2Anims,
          panel.animate(
            [
              {
                opacity: 0,
                transform: `translate3d(0, ${26 * D}px, 0) scale(0.985)`,
              },
              { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
            ],
            { duration: 1000, delay: 400, easing: REVEAL, fill: "both" }
          )
        );
      }

      animateLift(s2Anims, s2.querySelector(".panel-head-row"), 10, 550, 680);

      const chatCard = s2.querySelector(".chat-card");
      if (chatCard) {
        track(
          s2Anims,
          chatCard.animate(
            [
              { transform: `translate3d(0, ${18 * D}px, 0)` },
              { transform: "translate3d(0, 0, 0)" },
            ],
            { duration: 850, delay: 720, easing: REVEAL, fill: "both" }
          )
        );
      }

      animateLift(s2Anims, s2.querySelector(".chat-inputbar"), 10, 550, 1080);

      Promise.all(s2Anims.map((a) => a.finished.catch(() => {}))).then(() => {
        if (cancelled) return;
        root.classList.remove("entrance-s2");
        s2Anims.forEach((a) => {
          try {
            a.cancel();
          } catch {
            // ignore
          }
        });
      });
    };

    const fontsReady =
      document.fonts && document.fonts.ready
        ? document.fonts.ready
        : Promise.resolve();
    const timeout = new Promise((resolve) => setTimeout(resolve, 400));
    Promise.race([fontsReady, timeout]).then(runSection1);

    let observer;
    if (s2Ref.current && "IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              observer.disconnect();
              runSection2();
              break;
            }
          }
        },
        { rootMargin: "0px 0px -20% 0px", threshold: 0 }
      );
      observer.observe(s2Ref.current);
    } else {
      root.classList.remove("entrance-s2");
    }

    return () => {
      cancelled = true;
      if (observer) observer.disconnect();
    };
  }, []);

  function handleSelectTab(tabId) {
    setActiveTab(tabId);
    setMenuOpen(false);
    if (s2Ref.current) {
      s2Ref.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div className="landing-root">
      {/* SECTION 1 — HERO */}
      <section className="section-one" id="home" ref={s1Ref}>
        <div className="page">
          <header className="landing-topbar">
            <a href="#home" className="brand-link" aria-label="Home">
              <LogoMark className="brand-logo" />
              <span className="brand-wordmark">Model Arena</span>
            </a>

            <nav aria-label="Primary">
              <ul className="nav-links">
                {PREVIEW_TABS.map((tab) => (
                  <li key={tab.id}>
                    <a
                      href="#features"
                      className={activeTab === tab.id ? "is-active" : ""}
                      onClick={(e) => {
                        e.preventDefault();
                        handleSelectTab(tab.id);
                      }}
                    >
                      {tab.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="topbar-actions">
              <button
                type="button"
                className="start-free"
                onClick={onGetStarted}
              >
                Start Free
              </button>
              <button
                type="button"
                className="burger"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                aria-controls="navOverlay"
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <span />
                <span />
                <span />
              </button>
            </div>
          </header>

          <main className="hero-main">
            <h1 className="hero-title">
              <span className="hl-mask">
                <span className="hl-line">Think clearly.</span>
              </span>
              <span className="hl-mask">
                <span className="hl-line">Decide confidently</span>
              </span>
            </h1>

            <p className="hero-subtitle" data-enter>
              Blind A/B/C model evaluation for your team,
              <br />
              structured reasoning and weighted rankings.
            </p>

            <div className="composer-shell" data-enter>
              <div className="composer hero-features-card">
                <div className="composer-glow" aria-hidden="true" />

                <div className="hero-features-grid">
                  {CORE_FEATURES.map((feat) => (
                    <div key={feat.kicker} className="hero-feature-item" data-enter>
                      <span className="hero-feature-kicker">{feat.kicker}</span>
                      <h2 className="hero-feature-title">{feat.title}</h2>
                      <p className="hero-feature-desc">{feat.desc}</p>
                    </div>
                  ))}
                </div>

                <div className="composer-controls">
                  <button
                    type="button"
                    className="chip chip-pill"
                    data-enter
                    onClick={() => handleSelectTab("bench")}
                  >
                    <span>Explore previews</span>
                  </button>

                  <div className="composer-spacer" />

                  <button
                    type="button"
                    className="send-btn"
                    aria-label="Launch Model Arena"
                    data-enter
                    onClick={onGetStarted}
                  >
                    <span className="send-inner">
                      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path
                          d="M12 18V6M6.5 11.5 12 6l5.5 5.5"
                          stroke="#fafafa"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </main>
        </div>
      </section>

      {/* SECTION 2 — INTERACTIVE WORKSPACE PREVIEWS */}
      <section className="section-two" id="features" ref={s2Ref}>
        <div className="s2-wrap">
          <h2 className="s2-title">
            <span className="hl-mask">
              <span className="hl-line">Built for human thinking.</span>
            </span>
            <span className="hl-mask">
              <span className="hl-line">Powered by structured intelligence.</span>
            </span>
          </h2>

          <p className="s2-subhead" data-enter>
            Run prompts across multiple models in parallel. Score without bias.
            <br />
            Explore every view of the arena before you sign in.
          </p>

          <div className="panel" data-enter>
            <div className="panel-head-row" data-enter>
              <div className="live-reason">
                <span className="live-dot" aria-hidden="true" />
                <span>Interactive preview</span>
              </div>

              <div className="preview-tabs" role="tablist" aria-label="Workspace views">
                {PREVIEW_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    className={`preview-tab-btn ${activeTab === tab.id ? "is-active" : ""}`}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="chat-card preview-card" role="tabpanel">
              {activeTab === "bench" && (
                <div className="dummy-view">
                  <div className="dummy-bar">
                    <div>
                      <span className="dummy-kicker">Agency task</span>
                      <div className="dummy-title">Enterprise Re-engagement</div>
                    </div>
                    <div className="dummy-weights">
                      <span>α quality 0.50</span>
                      <span>β speed 0.25</span>
                      <span>γ cost 0.25</span>
                    </div>
                  </div>

                  <div className="dummy-prompt">
                    “Analyze our February churn rate and draft a concise re-engagement email for inactive enterprise accounts.”
                  </div>

                  <div className="dummy-grid-3">
                    <div className="dummy-draft">
                      <div className="dummy-draft-head">
                        <span className="dummy-letter">A</span>
                        <span className="dummy-meta">410 ms · Masked</span>
                      </div>
                      <p className="dummy-body">
                        Subject: Quick check-in on your Q1 workflow
                        {"\n\n"}
                        Hi Sarah, noticed your team hasn’t run a batch since Feb 12. We’ve added 3x faster parallel evals—want a 10-min walkthrough?
                      </p>
                    </div>

                    <div className="dummy-draft">
                      <div className="dummy-draft-head">
                        <span className="dummy-letter">B</span>
                        <span className="dummy-meta">680 ms · Masked</span>
                      </div>
                      <p className="dummy-body">
                        Subject: Your workspace insights are ready
                        {"\n\n"}
                        February churn concentrated in mid-market seats (15% dip). Sharing a tailored playbook to reactivate dormant teams.
                      </p>
                    </div>

                    <div className="dummy-draft">
                      <div className="dummy-draft-head">
                        <span className="dummy-letter">C</span>
                        <span className="dummy-meta">520 ms · Masked</span>
                      </div>
                      <p className="dummy-body">
                        Subject: Pick up where you left off
                        {"\n\n"}
                        We reserved your benchmark templates and updated cost weights for faster model comparisons this quarter.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "scoring" && (
                <div className="dummy-view">
                  <div className="dummy-bar">
                    <div>
                      <span className="dummy-kicker">Evaluation mode</span>
                      <div className="dummy-title">Blind Scoring &amp; LLM Judge</div>
                    </div>
                    <div className="dummy-mode-pills">
                      <span className="dummy-pill is-on">Human Vote</span>
                      <span className="dummy-pill">LLM Judge</span>
                    </div>
                  </div>

                  <div className="dummy-grid-2">
                    <div className="dummy-draft is-winner">
                      <div className="dummy-draft-head">
                        <span className="dummy-letter">Model A</span>
                        <span className="dummy-score-badge">9.15 pts</span>
                      </div>
                      <div className="dummy-metrics">
                        <div><span>Quality</span><strong>9.5</strong></div>
                        <div><span>Speed</span><strong>9.0</strong></div>
                        <div><span>Cost</span><strong>8.6</strong></div>
                      </div>
                      <p className="dummy-reveal-note">
                        Revealed: <code>google/gemini-2.0-flash-exp:free</code>
                      </p>
                    </div>

                    <div className="dummy-draft">
                      <div className="dummy-draft-head">
                        <span className="dummy-letter">Model B</span>
                        <span className="dummy-score-badge">8.40 pts</span>
                      </div>
                      <div className="dummy-metrics">
                        <div><span>Quality</span><strong>8.6</strong></div>
                        <div><span>Speed</span><strong>7.9</strong></div>
                        <div><span>Cost</span><strong>8.5</strong></div>
                      </div>
                      <p className="dummy-reveal-note">
                        Revealed: <code>meta-llama/llama-3.3-70b-instruct:free</code>
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "leaderboard" && (
                <div className="dummy-view">
                  <div className="dummy-lb">
                    <div className="dummy-lb-side">
                      <span className="dummy-kicker">Tasks</span>
                      <div className="dummy-lb-item is-active">Enterprise Re-engagement</div>
                      <div className="dummy-lb-item">SQL Query Synthesis</div>
                      <div className="dummy-lb-item">Executive Brief</div>
                      <div className="dummy-lb-item">Support Triage</div>
                    </div>

                    <div className="dummy-lb-main">
                      <div className="dummy-bar">
                        <div className="dummy-title">Enterprise Re-engagement</div>
                        <span className="dummy-kicker">42 votes</span>
                      </div>

                      <div className="dummy-rank-list">
                        <div className="dummy-rank-row is-first">
                          <span className="dummy-rank-num">1</span>
                          <span className="dummy-rank-model">google/gemini-2.0-flash-exp:free</span>
                          <span className="dummy-rank-votes">18 votes</span>
                          <span className="dummy-rank-score">9.24</span>
                        </div>
                        <div className="dummy-rank-row">
                          <span className="dummy-rank-num">2</span>
                          <span className="dummy-rank-model">meta-llama/llama-3.3-70b-instruct:free</span>
                          <span className="dummy-rank-votes">14 votes</span>
                          <span className="dummy-rank-score">8.81</span>
                        </div>
                        <div className="dummy-rank-row">
                          <span className="dummy-rank-num">3</span>
                          <span className="dummy-rank-model">qwen/qwen-2.5-72b-instruct:free</span>
                          <span className="dummy-rank-votes">10 votes</span>
                          <span className="dummy-rank-score">8.45</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "new-task" && (
                <div className="dummy-view">
                  <div className="dummy-bar">
                    <div>
                      <span className="dummy-kicker">Admin studio</span>
                      <div className="dummy-title">Create Benchmark Task</div>
                    </div>
                    <div className="dummy-weights">
                      <span>α 0.50</span>
                      <span>β 0.25</span>
                      <span>γ 0.25</span>
                    </div>
                  </div>

                  <div className="dummy-prompt">
                    Task: <strong>Executive Q3 Brief</strong> — Summarize revenue drivers and churn cohorts in under 180 words.
                  </div>

                  <div className="dummy-grid-2">
                    <div className="dummy-tile">
                      <span className="dummy-rank-model">meta-llama/llama-3.3-70b-instruct:free</span>
                      <strong className="dummy-tile-cost">$0.00</strong>
                    </div>
                    <div className="dummy-tile">
                      <span className="dummy-rank-model">google/gemini-2.0-flash-exp:free</span>
                      <strong className="dummy-tile-cost">$0.00</strong>
                    </div>
                    <div className="dummy-tile">
                      <span className="dummy-rank-model">anthropic/claude-3.5-sonnet</span>
                      <strong className="dummy-tile-cost">$3.00</strong>
                    </div>
                    <div className="dummy-tile is-dashed">
                      <span>+ Add OpenRouter model</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="chat-inputbar" data-enter>
                <span className="chat-input-placeholder">
                  Launch Model Arena to run live evaluations
                </span>
                <div className="chat-input-actions">
                  <button
                    type="button"
                    className="chat-send-btn"
                    aria-label="Open Model Arena"
                    onClick={onGetStarted}
                  >
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M12 18V6M6.5 11.5 12 6l5.5 5.5"
                        stroke="#fff"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MOBILE NAV OVERLAY */}
      <div
        id="navOverlay"
        className={`nav-overlay ${menuOpen ? "open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!menuOpen}
        aria-label="Mobile navigation"
      >
        <div className="nav-overlay-inner">
          <div className="nav-overlay-head">
            <a
              href="#home"
              className="brand-link"
              aria-label="Home"
              onClick={() => setMenuOpen(false)}
            >
              <LogoMark className="brand-logo" />
              <span className="brand-wordmark">Model Arena</span>
            </a>
            <button
              type="button"
              className="burger"
              aria-label="Close menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(false)}
            >
              <span />
              <span />
              <span />
            </button>
          </div>

          <nav className="nav-overlay-links" aria-label="Mobile links">
            {PREVIEW_TABS.map((tab) => (
              <a
                key={tab.id}
                href="#features"
                onClick={(e) => {
                  e.preventDefault();
                  handleSelectTab(tab.id);
                }}
              >
                {tab.label}
              </a>
            ))}
          </nav>

          <div className="nav-overlay-foot">
            <div className="nav-overlay-bar" aria-hidden="true" />
            <button
              type="button"
              className="nav-overlay-cta"
              onClick={() => {
                setMenuOpen(false);
                onGetStarted();
              }}
            >
              Start Free
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
