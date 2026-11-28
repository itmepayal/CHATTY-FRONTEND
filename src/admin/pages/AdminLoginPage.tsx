import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Shield, Lock, Mail, Eye, EyeOff, Sun, Moon, ArrowLeft } from "lucide-react";
import { ChattyLogo } from "../../components/common/ChattyLogo.jsx";
import { useAdminStore } from "../stores/useAdminStore";
import { resolvePostLoginDestination } from "../utils/postLoginRedirect";
import { applyAndPersistChattyTheme, getActiveChattyTheme } from "../utils/themeSync";
import { AdminThemeSelector } from "../components/AdminThemeSelector";
import { isThemeDark } from "../../config/appearance.config.js";
import { customToast as toast } from "../../components/toast";

export const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const adminUser = useAdminStore((s) => s.adminUser);
  const isLoggingIn = useAdminStore((s) => s.isLoggingIn);
  const authError = useAdminStore((s) => s.authError);
  const twoFactorChallenge = useAdminStore((s) => s.twoFactorChallenge);
  const mfaEnrollmentChallenge = useAdminStore((s) => s.mfaEnrollmentChallenge);
  const loginAdmin = useAdminStore((s) => s.loginAdmin);
  const verifyAdmin2FA = useAdminStore((s) => s.verifyAdmin2FA);
  const completeAdminMfaEnrollment = useAdminStore(
    (s) => s.completeAdminMfaEnrollment,
  );
  const clearTwoFactorChallenge = useAdminStore((s) => s.clearTwoFactorChallenge);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [theme, setTheme] = useState<string>(() => getActiveChattyTheme());

  useEffect(() => {
    if (adminUser) {
      navigate(resolvePostLoginDestination(adminUser), { replace: true });
    }
  }, [adminUser, navigate]);

  const handleToggleTheme = () => {
    const next = isThemeDark(theme) ? "light" : "dark";
    applyAndPersistChattyTheme(next);
    setTheme(next);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const dest = await loginAdmin(email.trim(), password);
    if (dest) {
      toast.success("Signed in to Chatty Admin Console");
      navigate(dest, { replace: true });
    }
  };

  const handle2FASubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const dest = await verifyAdmin2FA(totpCode.trim(), useRecovery);
    if (dest) {
      toast.success("Two-factor authentication verified");
      navigate(dest, { replace: true });
    }
  };

  const handleEnrollmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const dest = await completeAdminMfaEnrollment(totpCode.trim());
    if (dest) {
      toast.success("Mandatory 2FA enrolled and verified");
      navigate(dest, { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-base-200/40 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-md w-full mx-auto flex items-center justify-between">
        <Link
          to="/chat"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-base-content/70 hover:text-primary"
        >
          <ArrowLeft className="size-3.5" />
          Back to Chatty
        </Link>
        <div className="flex items-center gap-1.5">
          <AdminThemeSelector
            currentTheme={theme}
            onThemeChange={setTheme}
            compact
          />
          <button
            type="button"
            onClick={handleToggleTheme}
            className="btn btn-ghost btn-sm btn-circle"
            title="Toggle light/dark theme"
          >
            {isThemeDark(theme) ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
          </button>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto my-auto rounded-2xl admin-surface bg-base-100 border border-base-300 shadow-lg p-6 sm:p-8 space-y-6 animate-fadeIn">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <ChattyLogo className="size-7" animated={false} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-base-content">
              Chatty Admin Console
            </h1>
            <p className="text-xs text-base-content/60 mt-1">
              {mfaEnrollmentChallenge
                ? "Mandatory 2FA setup required before accessing administrative tools."
                : twoFactorChallenge
                  ? "Enter your authenticator verification code to finish sign-in."
                  : "Restricted access for authorized Chatty platform administrators."}
            </p>
          </div>
        </div>

        {authError && (
          <div className="alert alert-error rounded-xl text-xs py-2.5">
            <span>{authError}</span>
          </div>
        )}

        {mfaEnrollmentChallenge ? (
          <form onSubmit={handleEnrollmentSubmit} className="space-y-4">
            {mfaEnrollmentChallenge.qrCodeDataUrl && (
              <div className="flex justify-center">
                <img
                  src={mfaEnrollmentChallenge.qrCodeDataUrl}
                  alt="Scan Authenticator QR"
                  className="size-40 rounded-xl border border-base-300 bg-white p-2"
                />
              </div>
            )}
            <div className="rounded-xl bg-base-200/70 p-2.5 text-center">
              <p className="text-[11px] text-base-content/60">Manual Setup Key</p>
              <p className="text-xs font-mono font-bold break-all">
                {mfaEnrollmentChallenge.secret}
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                Verify 6-Digit Code
              </label>
              <input
                type="text"
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="000000"
                className="input input-bordered w-full rounded-xl text-center tracking-widest font-mono bg-base-100"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={clearTwoFactorChallenge}
                className="btn btn-ghost flex-1 rounded-xl"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={isLoggingIn}
                className="btn btn-primary flex-1 rounded-xl font-semibold"
              >
                {isLoggingIn && (
                  <span className="loading loading-spinner loading-xs" />
                )}
                Complete 2FA Setup
              </button>
            </div>
          </form>
        ) : !twoFactorChallenge ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                Admin Email
              </label>
              <label className="input input-bordered flex items-center gap-2 rounded-xl w-full bg-base-100">
                <Mail className="size-4 text-base-content/50" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@chatty.local"
                  className="grow text-sm"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                Password
              </label>
              <label className="input input-bordered flex items-center gap-2 rounded-xl w-full bg-base-100">
                <Lock className="size-4 text-base-content/50" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="grow text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-base-content/50 hover:text-base-content"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </label>
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="btn btn-primary w-full rounded-xl font-semibold"
            >
              {isLoggingIn && <span className="loading loading-spinner loading-xs" />}
              <Shield className="size-4" />
              Sign In to Admin Console
            </button>
          </form>
        ) : (
          <form onSubmit={handle2FASubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                {useRecovery ? "Recovery Code" : "6-Digit Authenticator Code"}
              </label>
              <input
                type="text"
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder={useRecovery ? "XXXX-XXXX" : "000000"}
                className="input input-bordered w-full rounded-xl text-center tracking-widest font-mono bg-base-100"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setUseRecovery((v) => !v);
                setTotpCode("");
              }}
              className="text-xs text-primary hover:underline block"
            >
              {useRecovery
                ? "Use authenticator TOTP code instead"
                : "Use backup recovery code instead"}
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={clearTwoFactorChallenge}
                className="btn btn-ghost flex-1 rounded-xl"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={isLoggingIn}
                className="btn btn-primary flex-1 rounded-xl font-semibold"
              >
                {isLoggingIn && (
                  <span className="loading loading-spinner loading-xs" />
                )}
                Verify 2FA
              </button>
            </div>
          </form>
        )}

        <div className="rounded-xl bg-base-200/60 border border-base-300 px-3 py-2.5 text-[11px] text-base-content/70 flex items-center gap-2">
          <Lock className="size-3.5 text-primary shrink-0" />
          <span>
            RBAC enforced on server. All administrative actions are logged to
            immutable audit storage.
          </span>
        </div>
      </div>

      <p className="text-center text-xs text-base-content/50">
        CHATTY Enterprise Governance • E2EE Zero-Knowledge Compliant
      </p>
    </div>
  );
};
