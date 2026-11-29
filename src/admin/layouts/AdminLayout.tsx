import React, { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { MotionConfig, motion } from "framer-motion";
import { Wrench } from "lucide-react";
import "../styles/admin.css";
import { AdminSidebar } from "../components/AdminSidebar";
import { AdminTopbar } from "../components/AdminTopbar";
import { useAdminSocket } from "../hooks/useAdminSocket";
import { usePlatformConfigStore } from "../../store/usePlatformConfigStore";
import { formatDateTime } from "../utils/formatters";

interface AdminLayoutProps {
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  useAdminSocket();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const platformConfig = usePlatformConfigStore((s) => s.config);
  const fetchPublicConfig = usePlatformConfigStore((s) => s.fetchPublicConfig);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname]);

  useEffect(() => {
    fetchPublicConfig();
    const onRemote = () => fetchPublicConfig({ force: true });
    window.addEventListener("chatty:admin-settings-updated", onRemote);
    return () =>
      window.removeEventListener("chatty:admin-settings-updated", onRemote);
  }, [fetchPublicConfig]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="admin-shell-viewport w-full overflow-hidden flex bg-base-200/45 text-base-content">
        <AdminSidebar />
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <AdminTopbar />
          {platformConfig.maintenanceMode && (
            <div
              role="status"
              className="shrink-0 border-b border-warning/35 bg-warning/12 px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Wrench className="size-3.5 text-warning shrink-0" />
                <span className="font-semibold text-base-content">
                  Maintenance Mode: ACTIVE
                </span>
                <span className="text-base-content/75 truncate">
                  Public traffic &amp; signups restricted (HTTP 503)
                  {platformConfig.updatedAt
                    ? ` • Updated ${formatDateTime(platformConfig.updatedAt)}`
                    : ""}
                </span>
              </div>
              {location.pathname !== "/admin/settings" && (
                <Link
                  to="/admin/settings"
                  className="btn btn-xs btn-warning rounded-lg shrink-0"
                >
                  Manage in Settings
                </Link>
              )}
            </div>
          )}
          <main
            ref={mainRef}
            className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain"
          >
            <div className="px-4 py-5 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="space-y-6"
              >
                {children}
              </motion.div>
            </div>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
};
