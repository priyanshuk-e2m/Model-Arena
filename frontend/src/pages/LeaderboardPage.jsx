import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";

const VOTES_PER_PAGE = 5;

export default function LeaderboardPage({ user }) {
  const [board, setBoard] = useState([]);
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [votes, setVotes] = useState([]);
  const [votesPage, setVotesPage] = useState(1);
  const [loadingVotes, setLoadingVotes] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/leaderboard")
      .then((data) => {
        setBoard(data);
        if (data.length > 0) {
          setSelectedTaskId(data[0].task_id);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingBoard(false));
  }, []);

  useEffect(() => {
    if (!selectedTaskId) return;
    setVotesPage(1);
    setLoadingVotes(true);
    apiRequest(`/leaderboard/${selectedTaskId}/votes`)
      .then(setVotes)
      .catch((err) => setError(err.message))
      .finally(() => setLoadingVotes(false));
  }, [selectedTaskId]);

  const selectedTask = board.find((t) => t.task_id === selectedTaskId);
  const totalPages = Math.max(1, Math.ceil(votes.length / VOTES_PER_PAGE));
  const currentPage = Math.min(votesPage, totalPages);
  const startIdx = (currentPage - 1) * VOTES_PER_PAGE;
  const paginatedVotes = votes.slice(startIdx, startIdx + VOTES_PER_PAGE);

  if (loadingBoard) {
    return (
      <section className="stack" aria-busy="true" aria-label="Loading leaderboard">
        <div className="lb-shell">
          <aside className="lb-sidebar">
            <div className="lb-sidebar-title">Tasks</div>
            <div className="skeleton-stack" style={{ padding: "0 8px" }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="skeleton" style={{ height: 40, borderRadius: 8 }} />
              ))}
            </div>
          </aside>
          <div className="lb-main">
            <div>
              <div className="lb-header">
                <div className="skeleton" style={{ width: 220, height: 28 }} />
                <div className="skeleton" style={{ width: 160, height: 18 }} />
              </div>
              <div className="lb-rank-list" style={{ marginTop: 20 }}>
                {[1, 2, 3].map((i) => (
                  <div key={i} className="skeleton" style={{ height: 58, borderRadius: 10 }} />
                ))}
              </div>
            </div>
            <div className="lb-votes-section">
              <div className="skeleton" style={{ width: 160, height: 20, marginBottom: 14 }} />
              <div className="skeleton-stack">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="skeleton" style={{ height: 48 }} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="stack">
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <div className="lb-shell">
        <aside className="lb-sidebar" aria-label="Tasks">
          <div className="lb-sidebar-title">Tasks</div>
          {board.map((task) => (
            <button
              key={task.task_id}
              type="button"
              className={`lb-task-btn ${task.task_id === selectedTaskId ? "is-active" : ""}`}
              onClick={() => setSelectedTaskId(task.task_id)}
            >
              {task.task_name}
            </button>
          ))}
        </aside>

        <div className="lb-main">
          {!selectedTask ? (
            <p className="quiet">No tasks available yet.</p>
          ) : (
            <>
              <div>
                <div className="lb-header">
                  <h1>{selectedTask.task_name}</h1>
                  <span className="rate">
                    α {selectedTask.alpha} · β {selectedTask.beta} · γ {selectedTask.gamma}
                  </span>
                </div>

                {selectedTask.rankings.length === 0 ? (
                  <p className="quiet" style={{ marginTop: 16 }}>
                    No votes recorded for this task yet.
                  </p>
                ) : (
                  <div className="lb-rank-list" style={{ marginTop: 20 }}>
                    {selectedTask.rankings.map((r, idx) => (
                      <div
                        key={r.model_id}
                        className={`lb-rank-row ${idx === 0 ? "is-first" : ""}`}
                      >
                        <span className="lb-rank-num">{idx + 1}</span>
                        <span className="lb-rank-model">{r.model_id}</span>
                        <span className="quiet">
                          {r.vote_count} {r.vote_count === 1 ? "vote" : "votes"}
                        </span>
                        <span className="lb-rank-score">{r.avg_score}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lb-votes-section">
                <div className="lb-votes-head">
                  <h2>
                    {user?.role === "admin" ? "All votes" : "Your votes"} ({loadingVotes ? "…" : votes.length})
                  </h2>
                  {!loadingVotes && votes.length > VOTES_PER_PAGE && (
                    <span className="quiet">
                      Showing {startIdx + 1}–{Math.min(startIdx + VOTES_PER_PAGE, votes.length)} of {votes.length}
                    </span>
                  )}
                </div>
                {loadingVotes ? (
                  <div className="skeleton-stack">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="skeleton" style={{ height: 48 }} />
                    ))}
                  </div>
                ) : votes.length === 0 ? (
                  <p className="quiet">No individual votes yet.</p>
                ) : (
                  <>
                    {paginatedVotes.map((v) => (
                      <div key={v.vote_id} className="vote-line">
                        <div>
                          <strong>{v.model_id}</strong>
                          <p className="quiet">
                            {v.voter_name}
                            {v.is_llm_judge ? " · LLM" : ""}
                            {v.latency_ms != null ? ` · ${v.latency_ms} ms` : ""}
                          </p>
                        </div>
                        <p className="quiet">
                          Q {v.quality_score} · S {v.speed_score} · C {v.cost_score} ·{" "}
                          <span className="vote-score" style={{ color: "var(--text)" }}>
                            {v.combined_score}
                          </span>
                        </p>
                      </div>
                    ))}

                    {totalPages > 1 && (
                      <nav className="lb-pagination" aria-label="Votes pagination">
                        <button
                          type="button"
                          className="btn-quiet"
                          disabled={currentPage === 1}
                          onClick={() => setVotesPage((p) => Math.max(1, p - 1))}
                        >
                          Previous
                        </button>

                        <div className="lb-page-numbers">
                          {getPageNumbers(currentPage, totalPages).map((item, idx) =>
                            item === "…" ? (
                              <span key={`ellipsis-${idx}`} className="lb-page-ellipsis">
                                …
                              </span>
                            ) : (
                              <button
                                key={item}
                                type="button"
                                className={`lb-page-btn ${item === currentPage ? "is-active" : ""}`}
                                aria-current={item === currentPage ? "page" : undefined}
                                onClick={() => setVotesPage(item)}
                              >
                                {item}
                              </button>
                            )
                          )}
                        </div>

                        <button
                          type="button"
                          className="btn-quiet"
                          disabled={currentPage === totalPages}
                          onClick={() => setVotesPage((p) => Math.min(totalPages, p + 1))}
                        >
                          Next
                        </button>
                      </nav>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function getPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  if (current > 3) pages.push("…");
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) pages.push(i);
  if (current < total - 2) pages.push("…");
  pages.push(total);
  return pages;
}
