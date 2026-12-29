import { useState } from "react";
import { apiRequest, getToken } from "../api/client";

const EMPTY_MODEL = { model_id: "", cost_usd: "0" };

export default function NewTaskPage({ onCreated, onRequireAuth }) {
  const [name, setName] = useState("");
  const [defaultPrompt, setDefaultPrompt] = useState("");
  const [alpha, setAlpha] = useState(0.5);
  const [beta, setBeta] = useState(0.25);
  const [gamma, setGamma] = useState(0.25);
  const [models, setModels] = useState([
    { model_id: "meta-llama/llama-3.3-70b-instruct:free", cost_usd: "0" },
    { model_id: "google/gemini-2.0-flash-exp:free", cost_usd: "0" },
  ]);
  const [error, setError] = useState("");

  function updateModel(index, patch) {
    setModels((prev) => prev.map((model, i) => (i === index ? { ...model, ...patch } : model)));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!getToken()) {
      onRequireAuth();
      return;
    }
    setError("");
    try {
      await apiRequest("/tasks", {
        method: "POST",
        body: JSON.stringify({
          name,
          default_prompt: defaultPrompt,
          alpha: Number(alpha),
          beta: Number(beta),
          gamma: Number(gamma),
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
    <form className="form-sheet" onSubmit={handleSubmit}>
      <h1>New task</h1>

      <label className="field">
        <span className="field-label">Task name</span>
        <input
          placeholder="SEO meta description"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </label>

      <label className="field">
        <span className="field-label">Default prompt</span>
        <textarea
          rows={3}
          placeholder="The prompt everyone on this task starts from."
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

      <div>
        <div className="sheet-head">
          <span className="field-label">Models</span>
          <button type="button" className="btn-quiet" onClick={() => setModels([...models, { ...EMPTY_MODEL }])}>
            Add a model
          </button>
        </div>
        <p className="field-help">Use the OpenRouter id exactly, such as provider/model:free. A wrong id fails the run.</p>

        <div className="model-list">
          {models.map((m, i) => (
            <div key={i} className="model-row">
              <label className="field">
                <span className="field-label">Model id</span>
                <input
                  placeholder="provider/model-name:free"
                  value={m.model_id}
                  onChange={(e) => updateModel(i, { model_id: e.target.value })}
                  required
                />
              </label>
              <label className="field">
                <span className="field-label">Cost ($ / 1M tokens)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="0.00"
                  value={m.cost_usd}
                  onChange={(e) => updateModel(i, { cost_usd: e.target.value })}
                />
              </label>
              {models.length > 2 ? (
                <button type="button" className="btn-quiet" onClick={() => setModels(models.filter((_, idx) => idx !== i))}>
                  Remove
                </button>
              ) : (
                <span />
              )}
            </div>
          ))}
        </div>
      </div>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <button className="btn-primary" type="submit">
        Save task
      </button>
    </form>
  );
}
