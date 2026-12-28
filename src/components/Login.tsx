import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { Mail, Lock, ArrowRight, ArrowLeft, Zap, Eye, EyeOff } from "lucide-react";
import "../components/styles/login.css";

const BASE_URL = import.meta.env.VITE_BASE_URL;

export default function Login() {
  const { login, loading, error } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isForgot, setIsForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState("");
  const [showForgotNewPassword, setShowForgotNewPassword] = useState(false);
  const [showForgotConfirmPassword, setShowForgotConfirmPassword] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      const user = await login(email, password);
      navigate(user.role === "admin" ? "/admin/dashboard" : "/employee/normal_tasks", { replace: true });
    } catch {
      // The authentication context exposes the error in the form.
    }
  }

  async function handleForgotSubmit(e: FormEvent) {
    e.preventDefault();
    setForgotError(null);
    setForgotSuccess(null);

    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError("Passwords do not match.");
      return;
    }

    setForgotLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/auth/forgot_password/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail, new_password: forgotNewPassword }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setForgotError(data.detail || data.email?.[0] || data.new_password?.[0] || "Failed to update password");
      } else {
        setForgotSuccess("Password updated successfully. Redirecting to sign in...");
        setEmail(forgotEmail);
        setPassword(forgotNewPassword);
        setTimeout(() => {
          setIsForgot(false);
          setForgotSuccess(null);
        }, 1500);
      }
    } catch {
      setForgotError("Network error. Please try again.");
    } finally {
      setForgotLoading(false);
    }
  }

  const openForgotPassword = () => {
    setForgotEmail(email);
    setForgotNewPassword("");
    setForgotConfirmPassword("");
    setForgotError(null);
    setForgotSuccess(null);
    setIsForgot(true);
  };

  const returnToSignIn = () => {
    setIsForgot(false);
    setForgotError(null);
    setForgotSuccess(null);
  };

  return (
    <div className="login-page">
      <main className="login-shell">
        <section className="login-form-panel">
          {!isForgot ? (
            <>
              <div className="login-form-heading">
                <img className="login-company-logo" src="/image.png" alt="J&amp;JP" />
                <span className="login-eyebrow">HRMS WORKSPACE</span>
                <h1 className="login-card-title">Hello!</h1>
                <p className="login-subtitle">Sign in to your account</p>
              </div>

              <form onSubmit={handleSubmit} className="login-form">
                <div className="login-input-wrap">
                  <Mail size={18} className="login-input-icon" />
                  <input
                    aria-label="Email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="login-input-with-icon"
                    autoFocus
                    required
                  />
                </div>

                <div className="login-input-wrap">
                  <Lock size={18} className="login-input-icon" />
                  <input
                    aria-label="Password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="login-input-with-icon"
                    required
                  />
                  <button
                    type="button"
                    className="login-password-toggle"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((visible) => !visible)}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                <div className="login-form-options">
                  <span className="login-secure-note">Secure sign in</span>
                  <button type="button" className="login-text-button" onClick={openForgotPassword}>
                    Forgot password?
                  </button>
                </div>

                {error && <div className="login-error-box">{error}</div>}

                <button type="submit" disabled={loading} className="login-button">
                  {loading ? "Signing in..." : <>Sign In <ArrowRight size={16} /></>}
                </button>
              </form>
            </>
          ) : (
            <>
              <button type="button" className="login-back-button" onClick={returnToSignIn}>
                <ArrowLeft size={15} /> Back to sign in
              </button>
              <div className="login-form-heading">
                <span className="login-eyebrow">ACCOUNT ACCESS</span>
                <h1 className="login-card-title">Reset password</h1>
                <p className="login-subtitle">Choose a new password for your workspace account.</p>
              </div>

              <form onSubmit={handleForgotSubmit} className="login-form">
                <div className="login-input-wrap">
                  <Mail size={18} className="login-input-icon" />
                  <input
                    aria-label="Registered email"
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Registered email"
                    className="login-input-with-icon"
                    autoFocus
                    required
                  />
                </div>
                <div className="login-input-wrap">
                  <Lock size={18} className="login-input-icon" />
                  <input
                    aria-label="New password"
                    type={showForgotNewPassword ? "text" : "password"}
                    value={forgotNewPassword}
                    onChange={(e) => setForgotNewPassword(e.target.value)}
                    placeholder="New password"
                    className="login-input-with-icon"
                    required
                  />
                  <button
                    type="button"
                    className="login-password-toggle"
                    aria-label={showForgotNewPassword ? "Hide new password" : "Show new password"}
                    aria-pressed={showForgotNewPassword}
                    onClick={() => setShowForgotNewPassword((visible) => !visible)}
                  >
                    {showForgotNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                <div className="login-input-wrap">
                  <Lock size={18} className="login-input-icon" />
                  <input
                    aria-label="Confirm new password"
                    type={showForgotConfirmPassword ? "text" : "password"}
                    value={forgotConfirmPassword}
                    onChange={(e) => setForgotConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="login-input-with-icon"
                    required
                  />
                  <button
                    type="button"
                    className="login-password-toggle"
                    aria-label={showForgotConfirmPassword ? "Hide confirmation password" : "Show confirmation password"}
                    aria-pressed={showForgotConfirmPassword}
                    onClick={() => setShowForgotConfirmPassword((visible) => !visible)}
                  >
                    {showForgotConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                {forgotError && <div className="login-error-box">{forgotError}</div>}
                {forgotSuccess && <div className="login-success-box">{forgotSuccess}</div>}

                <button type="submit" disabled={forgotLoading} className="login-button">
                  {forgotLoading ? "Updating..." : "Update Password"}
                </button>
              </form>
            </>
          )}
          <div className="login-footer-note">Protected by HRMS Security</div>
        </section>

        <aside className="login-welcome-panel">
          <div className="login-welcome-content">
            <div className="login-brand-badge">
              <span className="login-brand-icon"><Zap size={16} fill="currentColor" /></span>
              <span className="login-brand-badge-text">HRMS Workspace</span>
            </div>
            <span className="login-welcome-kicker">YOUR WORK, IN SYNC</span>
            <h2 className="login-brand-title">Interactive Team Portal</h2>
            <p className="login-brand-sub">Track tasks, attendance, and project workflows</p>
            <div className="login-welcome-rule" />
            <p className="login-welcome-detail">One workspace for your team and everyday work.</p>
          </div>
        </aside>
      </main>

      <div className="login-page-footer">HRMS Workspace <span>/</span> All rights reserved</div>
    </div>
  );
}
