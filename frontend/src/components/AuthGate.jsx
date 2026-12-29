import { useState } from "react";
import { apiRequest, setToken } from "../api/client";

export default function AuthGate({ onSuccess }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
      const body = mode === "login" ? { email, password } : { name, email, password };
      const data = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setToken(data.access_token);
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const submitLabel = loading
    ? mode === "login"
      ? "Signing in..."
      : "Creating account..."
    : mode === "login"
      ? "Sign in"
      : "Create account";

  return (
    <div className="gate">
      <span className="wordmark">Model Arena</span>

      <form className="gate-form" onSubmit={handleSubmit}>
        <h1>{mode === "login" ? "Sign in" : "Create an account"}</h1>
        <p className="gate-lead">
          {mode === "login"
            ? "Sign in to run a blind bench and read the board."
            : "Use your team email. You will score drafts before the model names show."}
        </p>

        {mode === "register" && (
          <label className="field">
            <span className="field-label">Name</span>
            <input
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
        )}

        <label className="field">
          <span className="field-label">Email</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span className="field-label">Password</span>
          <span className="password-row">
            <input
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button type="button" className="text-button" onClick={() => setShowPassword((s) => !s)}>
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
        </label>

        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}

        <button className="btn-primary" type="submit" disabled={loading}>
          {submitLabel}
        </button>

        <p className="quiet">
          {mode === "login" ? "Need an account? " : "Already have an account? "}
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setError("");
            }}
          >
            {mode === "login" ? "Create one" : "Sign in"}
          </button>
        </p>
      </form>

      <p className="gate-foot">Drafts stay blind until someone scores them.</p>
    </div>
  );
}
