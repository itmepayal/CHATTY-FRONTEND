import { Link } from "react-router-dom";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { useRegistrationAllowed } from "../../hooks/useRegistrationAllowed.js";

/**
 * Non-blocking warning displayed on Login when platform status verification
 * failed (`status === "error"`). Automatically disappears once settings verify.
 */
export const RegistrationStatusWarning = ({ compact = false }) => {
  const { status, loading, retry } = useRegistrationAllowed();

  if (status !== "error") return null;

  return (
    <div
      role="status"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/35 bg-warning/10 ${
        compact ? "px-3.5 py-2.5" : "px-4 py-2.5"
      } text-xs text-base-content`}
    >
      <span className="inline-flex items-center gap-2 font-medium">
        <AlertCircle className="size-4 text-warning shrink-0" />
        Could not verify platform status
      </span>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          disabled={loading}
          onClick={retry}
          className="btn btn-xs btn-warning rounded-lg gap-1"
        >
          {loading ? (
            <>
              <Loader2 className="size-3 animate-spin" />
              Retrying…
            </>
          ) : (
            <>
              <RefreshCw className="size-3" />
              Retry
            </>
          )}
        </button>
        <Link to="/admin/login" className="btn btn-xs btn-ghost rounded-lg">
          Admin Recovery
        </Link>
      </div>
    </div>
  );
};

export default RegistrationStatusWarning;
