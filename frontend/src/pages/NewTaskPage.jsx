import { useState } from "react";
import { apiRequest, getToken } from "../api/client";

export default function NewTaskPage({ onCreated, onRequireAuth }) {
  const [name, setName] = useState("");
  const [defaultPrompt, setDefaultPrompt] = useState("");
  const [alpha, setAlpha] = useState("0.5");
  const [beta, setBeta] = useState("0.25");
  const [gamma, setGamma] = useState("0.25");
  const [models, setModels] = useState([
    { model_id: "meta-llama/llama-3.3-70b-instruct:free", cost_usd: "0" },
    { model_id: "google/gemini-2.0-flash-exp:free", cost_usd: "0" },
  ]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [draftModelName, setDraftModelName] = useState("");
  const [draftCost, setDraftCost] = useState("");
  const [error, setError] = useState("");

  function handleAddModel(e) {
    e.preventDefault();
    const trimmed = draftModelName.trim();
    if (!trimmed) return;
    setModels((prev) => [
      ...prev,
      { model_id: trimmed, cost_usd: draftCost === "" ? "0" : draftCost },
    ]);
    setDraftModelName("");
    setDraftCost("");
    setShowAddModal(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!getToken()) {
      onRequireAuth();
      return;
    }
    if (models.length < 2) {
      setError("Add at least 2 models.");
      return;
    }
    setError("");
    try {
      await apiRequest("/tasks", {
        method: "POST",
        body: JSON.stringify({
          name,
          default_prompt: defaultPrompt,
          alpha: parseFloat(alpha) || 0.5,
          beta: parseFloat(beta) || 0.25,
          gamma: parseFloat(gamma) || 0.25,
          models_config: models.map((m) => {
            const cost = parseFloat(m.cost_usd) || 0;
            return {
              model_id: m.model_id,
              cost_label: cost === 0 ? "Free" : `$${cost}`,
              cost_usd: cost,
            };
          }),
        }),
      });
      onCreated();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="new-task-wrap">
      <h1>New task</h1>

      <form className="stack" style={{ gap: 20 }} onSubmit={handleSubmit}>
        <label className="field">
          <span className="field-label">Title</span>
          <input
            placeholder="Task title"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span className="field-label">Prompt</span>
          <textarea
            rows={4}
            placeholder="Write a detailed prompt for the agency task"
            value={defaultPrompt}
            onChange={(e) => setDefaultPrompt(e.target.value)}
            required
          />
        </label>

        <div className="weight-row">
          <label className="field">
            <span className="field-label">α quality</span>
            <input type="number" step="0.05" value={alpha} onChange={(e) => setAlpha(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">β speed</span>
            <input type="number" step="0.05" value={beta} onChange={(e) => setBeta(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">γ cost</span>
            <input type="number" step="0.05" value={gamma} onChange={(e) => setGamma(e.target.value)} />
          </label>
        </div>

        <div className="field" style={{ gap: 10 }}>
          <span className="field-label">Models</span>
          <p className="field-help">
            Enter OpenRouter model IDs (e.g. provider/model-name:free) and cost per 1M tokens.
          </p>

          <div className="model-cards-grid">
            {models.map((m, i) => {
              const cost = parseFloat(m.cost_usd) || 0;
              return (
                <div key={i} className="model-tile">
                  <span className="model-tile-name">{m.model_id}</span>
                  <span className="model-tile-cost">${cost.toFixed(2)}</span>
                  {models.length > 2 && (
                    <button
                      type="button"
                      className="model-tile-remove"
                      aria-label={`Remove ${m.model_id}`}
                      onClick={() => setModels(models.filter((_, idx) => idx !== i))}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              className="add-model-tile"
              onClick={() => setShowAddModal(true)}
            >
              + Add model
            </button>
          </div>
        </div>

        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}

        <div>
          <button className="btn-primary" type="submit">
            Save task
          </button>
        </div>
      </form>

      {showAddModal && (
        <div className="sheet-backdrop" onClick={() => setShowAddModal(false)}>
          <form
            className="sheet-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddModel}
          >
            <div className="sheet-modal-head">
              <h2>Add a model</h2>
              <button type="button" className="btn-quiet" onClick={() => setShowAddModal(false)}>
                Close
              </button>
            </div>

            <label className="field">
              <span className="field-label">Model name</span>
              <input
                placeholder="provider/model-name:free"
                value={draftModelName}
                onChange={(e) => setDraftModelName(e.target.value)}
                required
                autoFocus
              />
            </label>

            <label className="field">
              <span className="field-label">Cost ($ / 1M tokens)</span>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="$0.00"
                value={draftCost}
                onChange={(e) => setDraftCost(e.target.value)}
              />
            </label>

            <button className="btn-primary" type="submit" style={{ width: "100%" }}>
              Add to task
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
