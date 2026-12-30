import { useEffect, useState } from "react";
import { API_URL, apiRequest, getToken } from "../api/client";

export default function ArenaPage({ onRequireAuth }) {
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [running, setRunning] = useState(false);
  const [runId, setRunId] = useState(null);
  const [cards, setCards] = useState({});
  const [evalMode, setEvalMode] = useState("human");
  const [humanVotes, setHumanVotes] = useState({});
  const [submittingVote, setSubmittingVote] = useState(false);
  const [revealed, setRevealed] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/tasks")
      .then((data) => {
        setTasks(data);
        if (data.length > 0) {
          setSelectedTaskId(String(data[0].id));
          setPrompt(data[0].default_prompt);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingTasks(false));
  }, []);

  const selectedTask = tasks.find((t) => String(t.id) === selectedTaskId);

  function handleTaskChange(e) {
    const id = e.target.value;
    setSelectedTaskId(id);
    const t = tasks.find((item) => String(item.id) === id);
    if (t) setPrompt(t.default_prompt);
    setRunId(null);
    setCards({});
    setRevealed(null);
  }

  async function handleRun() {
    if (!getToken()) {
      onRequireAuth();
      return;
    }
    setError("");
    setRunning(true);
    setRunId(null);
    setCards({});
    setRevealed(null);
    setHumanVotes({});

    try {
      const res = await fetch(`${API_URL}/arena/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ task_id: Number(selectedTaskId), prompt }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }));
        throw new Error(err.detail || "Failed to start run");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n\r?\n/);
        buffer = lines.pop() || "";

        for (const rawChunk of lines) {
          const chunk = rawChunk.trim();
          if (!chunk.startsWith("data: ")) continue;
          const ev = JSON.parse(chunk.slice(6));

          if (ev.type === "run_started") {
            setRunId(ev.run_id);
            const init = {};
            ev.labels.forEach((lbl) => {
              init[lbl] = { text: "", status: "streaming" };
            });
            setCards(init);
          } else if (ev.type === "delta") {
            setCards((prev) => ({
              ...prev,
              [ev.blind_label]: {
                ...prev[ev.blind_label],
                text: (prev[ev.blind_label]?.text || "") + ev.content,
              },
            }));
          } else if (ev.type === "done" || ev.type === "error") {
            setCards((prev) => ({
              ...prev,
              [ev.blind_label]: {
                text: ev.output_text || ev.error || "",
                status: ev.status,
                response_id: ev.response_id,
                latency_ms: ev.latency_ms,
                cost_usd: ev.cost_usd,
              },
            }));
            if (ev.response_id && ev.status === "success") {
              setHumanVotes((prev) => ({
                ...prev,
                [ev.response_id]: { quality_score: 4, speed_score: 4, cost_score: 4 },
              }));
            }
          }
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  async function handleRetry(label, responseId) {
    try {
      setCards((prev) => ({
        ...prev,
        [label]: { ...prev[label], status: "streaming", text: "Retrying..." },
      }));
      const res = await apiRequest(`/arena/retry/${responseId}`, { method: "POST" });
      setCards((prev) => ({
        ...prev,
        [label]: {
          text: res.output_text || "",
          status: res.status,
          response_id: res.response_id,
          latency_ms: res.latency_ms,
          cost_usd: res.cost_usd,
        },
      }));
      if (res.response_id && res.status === "success") {
        setHumanVotes((prev) => ({
          ...prev,
          [res.response_id]: { quality_score: 4, speed_score: 4, cost_score: 4 },
        }));
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleVoteSubmit() {
    if (!getToken()) {
      onRequireAuth();
      return;
    }
    setError("");
    setSubmittingVote(true);
    try {
      const payload =
        evalMode === "judge"
          ? { run_id: runId, use_llm_judge: true, judge_model: "langchain/raven-1:free" }
          : {
              run_id: runId,
              use_llm_judge: false,
              votes: Object.entries(humanVotes).map(([response_id, scores]) => ({
                response_id: Number(response_id),
                ...scores,
              })),
            };
      const data = await apiRequest("/arena/vote", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setRevealed(data.results);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingVote(false);
    }
  }

  const isVotingPhase = Boolean(runId) && !running;
  const hasDrafts = Object.keys(cards).length > 0;

  if (loadingTasks) {
    return (
      <section className="brief" aria-busy="true" aria-label="Loading bench">
        <div className="brief-top">
          <div className="field">
            <div className="skeleton" style={{ width: 90, height: 14 }} />
            <div className="skeleton" style={{ width: "100%", height: 44 }} />
          </div>
          <div className="skeleton" style={{ width: 220, height: 20 }} />
        </div>
        <div className="prompt-lock skeleton-stack">
          <div className="skeleton" style={{ width: 60, height: 14 }} />
          <div className="skeleton" style={{ width: "92%", height: 16 }} />
          <div className="skeleton" style={{ width: "70%", height: 16 }} />
        </div>
        <div className="skeleton" style={{ width: 150, height: 44, borderRadius: 8 }} />
      </section>
    );
  }

  return (
    <section className="brief">
      <div className="arena-composer-shell">
        <div className="arena-composer">
          <div className="composer-glow" aria-hidden="true" />

          <div className="brief-top-row">
            <label className="field">
              <span className="field-label">Agency task</span>
              <select value={selectedTaskId} onChange={handleTaskChange} disabled={running || tasks.length === 0}>
                {tasks.length === 0 && <option value="">No tasks yet</option>}
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>

            {selectedTask && (
              <p className="rate" aria-label="Score weights">
                <span>α quality <b>{selectedTask.alpha}</b></span>
                <span>β speed <b>{selectedTask.beta}</b></span>
                <span>γ cost <b>{selectedTask.gamma}</b></span>
              </p>
            )}
          </div>

          <div className="prompt-lock-inner">
            <span className="field-label">Prompt</span>
            <p>{prompt}</p>
          </div>

          <div className="actions">
            <button className="btn-primary" onClick={handleRun} disabled={running || !selectedTaskId}>
              {running ? "Writing..." : "Run the models"}
            </button>
            {isVotingPhase && (
              <button
                className="btn-quiet"
                onClick={() => {
                  setRunId(null);
                  setCards({});
                  setRevealed(null);
                }}
              >
                Start another run
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      {!hasDrafts && (
        <p className="empty-flight">
          {tasks.length === 0
            ? "No agency tasks yet. Add one under New task, then come back to run it."
            : ""}
        </p>
      )}

      {hasDrafts && (
        <div className="flight">
          {Object.entries(cards).map(([label, card]) => {
            const rev = revealed?.find((r) => r.blind_label === label);
            const failed = card.status === "error" || card.status === "timeout";
            return (
              <article key={label} className="draft" aria-label={rev ? `${label}, ${rev.model_id}` : label}>
                <div className={`place-card ${rev ? "is-open" : ""}`}>
                  <span className="letter">{placeLetter(label)}</span>
                  {rev && <span className="model-id">{rev.model_id}</span>}
                </div>

                <p className="draft-meta">{draftStatus(card)}</p>

                <div className={`manuscript ${failed ? "is-failed" : ""}`}>
                  {card.text ? (
                    card.text
                  ) : card.status === "streaming" ? (
                    <div className="skeleton-stack">
                      <div className="skeleton" style={{ width: "90%", height: 14 }} />
                      <div className="skeleton" style={{ width: "78%", height: 14 }} />
                      <div className="skeleton" style={{ width: "60%", height: 14 }} />
                    </div>
                  ) : (
                    "No text came back."
                  )}
                </div>

                {failed && card.response_id && (
                  <button className="btn-quiet" onClick={() => handleRetry(label, card.response_id)}>
                    Retry this model
                  </button>
                )}

                {isVotingPhase && !revealed && evalMode === "human" && card.response_id && (
                  <div className="slip">
                    {[
                      ["quality_score", "Quality"],
                      ["speed_score", "Speed"],
                      ["cost_score", "Cost"],
                    ].map(([field, name]) => (
                      <label key={field}>
                        {name}
                        <select
                          aria-label={`${name} for ${label}`}
                          value={humanVotes[card.response_id]?.[field] ?? 4}
                          onChange={(e) =>
                            setHumanVotes((prev) => ({
                              ...prev,
                              [card.response_id]: {
                                ...prev[card.response_id],
                                [field]: Number(e.target.value),
                              },
                            }))
                          }
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}

                {isVotingPhase && !revealed && evalMode === "judge" && !failed && (
                  <p className="quiet">Quality comes from the judge. Speed and cost still follow the rules.</p>
                )}

                {rev && (
                  <div className="reveal">
                    <span className="field-label">Combined score</span>
                    <span className="score">{rev.combined_score ?? "Skipped"}</span>
                    {rev.rationale && <p className="quiet">{rev.rationale}</p>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {isVotingPhase && !revealed && (
        <div className="verdict">
          <div className="mode-switch" role="group" aria-label="Who scores quality">
            <button
              className={`nav-link ${evalMode === "human" ? "is-active" : ""}`}
              onClick={() => setEvalMode("human")}
              disabled={submittingVote}
            >
              I'll score them
            </button>
            <button
              className={`nav-link ${evalMode === "judge" ? "is-active" : ""}`}
              onClick={() => setEvalMode("judge")}
              disabled={submittingVote}
            >
              LLM
            </button>
          </div>
          <button className="btn-primary" onClick={handleVoteSubmit} disabled={submittingVote}>
            {submittingVote
              ? evalMode === "judge"
                ? "Judging..."
                : "Submitting..."
              : evalMode === "judge"
              ? "Score with the judge and reveal"
              : "Submit scores and reveal"}
          </button>
        </div>
      )}
    </section>
  );
}

function placeLetter(label) {
  const word = String(label).trim().split(/\s+/).pop() || String(label);
  return word.length <= 2 ? word : String(label).slice(0, 1);
}

function draftStatus(card) {
  if (card.status === "timeout") return "Timed out";
  if (card.status === "error") return "Failed";
  if (card.status === "streaming") return "Still writing";
  const parts = [];
  if (card.latency_ms != null) parts.push(`${card.latency_ms} ms`);
  if (card.cost_usd != null) {
    parts.push(card.cost_usd === 0 ? "$0.00 (Free)" : `$${card.cost_usd}`);
  }
  return parts.length > 0 ? parts.join(" · ") : card.status || "";
}
