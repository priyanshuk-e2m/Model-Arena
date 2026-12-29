import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";

export default function LeaderboardPage() {
  const [board, setBoard] = useState([]);
  const [selectedTask, setSelectedTask] = useState(null);
  const [votes, setVotes] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/leaderboard")
      .then(setBoard)
      .catch((err) => setError(err.message));
  }, []);

  async function openTaskVotes(task) {
    setSelectedTask(task);
    try {
      const data = await apiRequest(`/leaderboard/${task.task_id}/votes`);
      setVotes(data);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="stack">
      <div className="page-intro">
        <h1>Leaderboard</h1>
        <p>Ranked model averages per task. Select any row or "Inspect votes" to view the vote ledger.</p>
      </div>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      {board.map((task) => (
        <div key={task.task_id} className="sheet-block">
          <div className="sheet-head">
            <h2>{task.task_name}</h2>
            <span className="rate">
              α <b>{task.alpha}</b> · β <b>{task.beta}</b> · γ <b>{task.gamma}</b>
            </span>
          </div>

          {task.rankings.length === 0 ? (
            <p className="quiet">No votes yet.</p>
          ) : (
            <div>
              {task.rankings.map((r, idx) => (
                <button
                  key={r.model_id}
                  type="button"
                  className="rank-line"
                  onClick={() => openTaskVotes(task)}
                >
                  <span className="rank-num">{idx + 1}</span>
                  <span className="rank-model">{r.model_id}</span>
                  <span className="rank-votes quiet">
                    {r.vote_count} {r.vote_count === 1 ? "vote" : "votes"}
                  </span>
                  <span className="rank-score">{r.avg_score}</span>
                </button>
              ))}
              <button
                type="button"
                className="see-votes"
                onClick={() => openTaskVotes(task)}
              >
                Inspect votes →
              </button>
            </div>
          )}
        </div>
      ))}

      {selectedTask && (
        <div className="ledger-backdrop" onClick={() => setSelectedTask(null)}>
          <div
            className="ledger"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ledger-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ledger-head">
              <div>
                <h2 id="ledger-title">{selectedTask.task_name}</h2>
                <p className="quiet">
                  {votes.length} {votes.length === 1 ? "vote" : "votes"} · α {selectedTask.alpha} · β {selectedTask.beta} · γ {selectedTask.gamma}
                </p>
              </div>
              <button className="btn-quiet" onClick={() => setSelectedTask(null)}>
                Close
              </button>
            </div>

            {votes.length === 0 ? (
              <p className="quiet">No votes recorded for this task.</p>
            ) : (
              votes.map((v) => (
                <div key={v.vote_id} className="vote-line">
                  <div>
                    <strong>{v.model_id}</strong>
                    <p className="quiet">
                      {v.voter_name}
                      {v.is_llm_judge ? " · LLM" : ""}
                    </p>
                  </div>
                  <p>
                    Q {v.quality_score} · S {v.speed_score} · C {v.cost_score} ·{" "}
                    <span className="vote-score">{v.combined_score}</span>
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
}
