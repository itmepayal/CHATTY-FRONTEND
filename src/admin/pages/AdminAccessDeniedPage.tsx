import React from "react";
import { Link } from "react-router-dom";
import { ShieldOff, ArrowLeft, LogOut } from "lucide-react";
import { useAdminStore } from "../stores/useAdminStore";
import { useAuthStore } from "../../store/useAuthStore.js";

export const AdminAccessDeniedPage: React.FC = () => {
  const logoutAdmin = useAdminStore((s) => s.logoutAdmin);
  const logoutUser = useAuthStore((s) => s.logout);

  const handleSignOut = async () => {
    await logoutAdmin().catch(() => {});
    await logoutUser().catch(() => {});
  };

  return (
    <div className="min-h-screen bg-base-200/40 flex items-center justify-center p-4 animate-fadeIn">
      <div className="max-w-md w-full rounded-2xl admin-surface bg-base-100 border border-base-300 shadow-lg p-8 text-center space-y-4">
        <div className="size-14 mx-auto rounded-2xl bg-error/10 text-error border border-error/20 flex items-center justify-center">
          <ShieldOff className="size-7" />
        </div>
        <h1 className="text-xl font-bold text-base-content">
          Access Restricted
        </h1>
        <p className="text-sm text-base-content/70">
          Your administrative account currently has no accessible permissions or
          is missing required authorization credentials. Contact a Super Admin
          to review your role grants.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Link to="/chat" className="btn btn-outline btn-sm rounded-xl">
            <ArrowLeft className="size-4" />
            Return to Chat
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="btn btn-error btn-sm rounded-xl"
          >
            <LogOut className="size-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
