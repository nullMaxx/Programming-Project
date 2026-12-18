import { useState } from "react";
import { ArrowRight, KeyRound, UserPlus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { StatePill } from "../components/StatePill";

const DEMO_ACCOUNTS = [
  {
    role: "Admin",
    name: "Dr. Anna Kowalska",
    email: "admin@biblioshelf.edu",
    pass: "Admin123!",
  },
  {
    role: "Member",
    name: "Maksym Likarchuk",
    email: "maksym@biblioshelf.edu",
    pass: "Member123!",
  },
  {
    role: "Member",
    name: "Sviatoslav Vus",
    email: "sviatoslav@biblioshelf.edu",
    pass: "Member123!",
  },
];

export function AuthPage({ onSuccess }) {
  const { publicSettings, login, register } = useAuth();
  const [mode, setMode] = useState("login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [studentId, setStudentId] = useState("");

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register({
          email,
          full_name: fullName,
          student_id: studentId || null,
          password,
        });
      }
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function fillDemo(account) {
    setMode("login");
    setEmail(account.email);
    setPassword(account.pass);
    setError("");
  }

  return (
    <div className="container auth-layout">
      <div>
        <h1 className="auth-hero-title">Borrow, track, and manage the UITM shelf.</h1>
        <p className="auth-hero-copy">
          Sign in with your university library account to search the catalog, borrow or reserve
          titles, and inspect active loans.
        </p>

        <div className="well">
          <div className="inline-actions" style={{ justifyContent: "space-between" }}>
            <h3>Demo desk accounts</h3>
            <span className="mono muted">
              Loan limit {publicSettings.max_active_loans_per_user} books
            </span>
          </div>

          <div className="demo-accounts-list">
            {DEMO_ACCOUNTS.map((acc) => (
              <div key={acc.email} className="demo-account-row">
                <div>
                  <div className="inline-actions">
                    <strong>{acc.name}</strong>
                    <StatePill tone={acc.role === "Admin" ? "ink" : "in"}>
                      {acc.role}
                    </StatePill>
                  </div>
                  <div className="mono muted" style={{ fontSize: "var(--text-xs)" }}>
                    {acc.email}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => fillDemo(acc)}
                >
                  Use account
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="well">
        <div className="tab-strip" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={`tab-btn${mode === "login" ? " is-active" : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            <KeyRound size={15} aria-hidden="true" />
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={`tab-btn${mode === "register" ? " is-active" : ""}`}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            <UserPlus size={15} aria-hidden="true" />
            Create account
          </button>
        </div>

        {mode === "register" && !publicSettings.allow_self_registration ? (
          <div className="banner banner--error" role="status">
            <span>
              Self-registration is currently disabled by library administrators. Contact the desk
              for an account.
            </span>
          </div>
        ) : null}

        {error ? (
          <div className="banner banner--error" role="alert">
            <span>{error}</span>
          </div>
        ) : null}

        <form className="auth-form-stack" onSubmit={handleSubmit}>
          {mode === "register" ? (
            <>
              <div className="field">
                <label className="field-label" htmlFor="auth-fullname">
                  Full name
                </label>
                <input
                  id="auth-fullname"
                  className="input"
                  type="text"
                  required
                  minLength={2}
                  placeholder="Elena Nowak"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="auth-studentid">
                  Student ID (optional)
                </label>
                <input
                  id="auth-studentid"
                  className="input mono"
                  type="text"
                  placeholder="74100"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                />
              </div>
            </>
          ) : null}

          <div className="field">
            <label className="field-label" htmlFor="auth-email">
              Email address
            </label>
            <input
              id="auth-email"
              className="input"
              type="email"
              required
              autoComplete="email"
              placeholder="name@biblioshelf.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="auth-password">
              Password
            </label>
            <input
              id="auth-password"
              className="input"
              type="password"
              required
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div style={{ marginTop: "var(--space-xs)" }}>
            <button
              type="submit"
              className="btn btn--primary"
              style={{ width: "100%" }}
              disabled={
                busy || (mode === "register" && !publicSettings.allow_self_registration)
              }
            >
              {busy
                ? "Please wait..."
                : mode === "login"
                  ? "Sign in to shelf"
                  : "Create member card"}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
