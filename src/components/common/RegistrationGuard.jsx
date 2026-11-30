import { useEffect, useRef } from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useRegistrationAllowed } from "../../hooks/useRegistrationAllowed.js";
import { usePlatformConfigStore } from "../../store/usePlatformConfigStore.js";
import { customToast } from "../toast";

/**
 * Protects `/register` against direct navigation and live config updates:
 * - While pending (`status === "loading"`): renders compact loader without flashing form
 * - When closed or unknown/failed (`registrationState !== "open"`): immediately redirects to `/login` (`replace`)
 * - When verified open (`registrationState === "open"`): renders children
 */
export const RegistrationGuard = ({ children }) => {
  const { registrationState, allowed, status } = useRegistrationAllowed();
  const fetchPublicConfig = usePlatformConfigStore((s) => s.fetchPublicConfig);
  const toastedRef = useRef(false);

  useEffect(() => {
    fetchPublicConfig({ force: true });
  }, [fetchPublicConfig]);

  useEffect(() => {
    if (registrationState === "closed" && !toastedRef.current) {
      toastedRef.current = true;
      customToast.info("New registrations are currently closed.", {
        id: "registration-closed-notice",
      });
    } else if (allowed) {
      toastedRef.current = false;
    }
  }, [registrationState, allowed]);

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-base-100 flex items-center justify-center p-6">
        <div className="rounded-2xl border border-base-300 bg-base-100 p-8 shadow-lg flex flex-col items-center gap-3 text-center">
          <Loader2 className="size-6 animate-spin text-primary" />
          <p className="text-xs text-base-content/65">
            Checking registration availability...
          </p>
        </div>
      </div>
    );
  }

  if (!allowed) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

export default RegistrationGuard;
