import { useState } from "react";
import { apiRequest, setToken, setUser } from "../api/client";

export default function AuthGate({ onSuccess, onBack }) {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e, mode) {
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
      setUser(data.user);
      onSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <div style={{ width: "100%", maxWidth: 900 }}>
        {onBack && (
          <div style={{ marginBottom: 14 }}>
            <button type="button" className="btn-quiet" onClick={onBack}>
              ← Back to home
            </button>
          </div>
        )}
        <div className="auth-wrap">
        <form
          className={`auth-form ${isRegister ? "is-off" : ""}`}
          style={{ visibility: isRegister ? "hidden" : "visible" }}
          onSubmit={(e) => handleSubmit(e, "login")}
        >
          <h1>Log in</h1>
          <label className="auth-field">
            Email
            <input
              type="email"
              placeholder="you@agency.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required={!isRegister}
            />
          </label>
          <label className="auth-field">
            Password
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required={!isRegister}
            />
          </label>
          {error && !isRegister && (
            <p className="alert" role="alert">{error}</p>
          )}
          <button className="btn-primary" type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Log in"}
          </button>
        </form>

        <form
          className={`auth-form ${!isRegister ? "is-off" : ""}`}
          style={{ visibility: isRegister ? "visible" : "hidden" }}
          onSubmit={(e) => handleSubmit(e, "register")}
        >
          <h1>Create account</h1>
          <label className="auth-field">
            Name
            <input
              type="text"
              placeholder="Alice Chen"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required={isRegister}
            />
          </label>
          <label className="auth-field">
            Email
            <input
              type="email"
              placeholder="you@agency.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required={isRegister}
            />
          </label>
          <label className="auth-field">
            Password
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required={isRegister}
            />
          </label>
          {error && isRegister && (
            <p className="alert" role="alert">{error}</p>
          )}
          <button className="btn-primary" type="submit" disabled={loading}>
            {loading ? "Creating..." : "Sign up"}
          </button>
        </form>

        <div className="auth-brand" style={{ left: isRegister ? "0%" : "50%" }}>
          <h2>Model Arena</h2>
          <p>{isRegister ? "Already have an account?" : "New here?"}</p>
          <button
            type="button"
            className="auth-toggle-btn"
            onClick={() => {
              setIsRegister((r) => !r);
              setError("");
            }}
          >
            {isRegister ? "Log in" : "Register"}
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}
