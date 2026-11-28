import React, { useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { ShieldCheck, KeyRound, ArrowLeft, Lock } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { resolvePostLoginDestination } from "../utils/postLoginRedirect";
import { ChattyLogo } from "../../components/common/ChattyLogo.jsx";
import { customToast as toast } from "../../components/toast";
import { getErrorMessage } from "../utils/formatters";

export const AdminAcceptInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(() => searchParams.get("token") || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await adminApi.acceptAdminInvitation(token.trim());
      toast.success("Administrative invitation accepted");
      const dest = resolvePostLoginDestination({
        accountType: "admin",
        role: "admin",
        adminRoles: res?.admin?.adminRoles || [],
        permissions: res?.admin?.effectivePermissions || [],
      });
      navigate(dest, { replace: true });
    } catch (err) {
      const msg = getErrorMessage(
        err,
        "Unable to accept invitation. Ensure you are signed into the matching 2FA-enabled Chatty account.",
      );
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-base-200/40 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-md w-full mx-auto">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-base-content/70 hover:text-primary"
        >
          <ArrowLeft className="size-3.5" />
          Back to Sign In
        </Link>
      </div>

      <div className="max-w-md w-full mx-auto my-auto rounded-2xl admin-surface bg-base-100 border border-base-300 shadow-lg p-6 sm:p-8 space-y-5">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <ChattyLogo className="size-7" animated={false} />
          </div>
          <h1 className="text-lg font-bold text-base-content">
            Accept Admin Invitation
          </h1>
          <p className="text-xs text-base-content/65">
            Sign in with your matching Chatty email and ensure 2FA is enabled before
            activating administrative privileges.
          </p>
        </div>

        {error && (
          <div className="alert alert-error rounded-xl text-xs py-2.5">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleAccept} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
              Invitation Token
            </label>
            <label className="input input-bordered flex items-center gap-2 rounded-xl w-full bg-base-100">
              <KeyRound className="size-4 text-base-content/50 shrink-0" />
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste invitation token..."
                className="grow text-xs font-mono"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary w-full rounded-xl font-semibold"
          >
            {submitting && <span className="loading loading-spinner loading-xs" />}
            <ShieldCheck className="size-4" />
            Accept & Activate Privileges
          </button>
        </form>

        <div className="rounded-xl bg-base-200/60 border border-base-300 px-3 py-2.5 text-[11px] text-base-content/70 flex items-center gap-2">
          <Lock className="size-3.5 text-primary shrink-0" />
          <span>
            Role grants are strictly verified from server-side SHA-256 invitation
            records.
          </span>
        </div>
      </div>

      <p className="text-center text-xs text-base-content/50">
        CHATTY Identity & Access Governance
      </p>
    </div>
  );
};
