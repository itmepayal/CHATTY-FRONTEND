import React, { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { MotionConfig, motion } from "framer-motion";
import "../styles/admin.css";
import { AdminSidebar } from "../components/AdminSidebar";
import { AdminTopbar } from "../components/AdminTopbar";
import { useAdminSocket } from "../hooks/useAdminSocket";

interface AdminLayoutProps {
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  useAdminSocket();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="admin-shell-viewport w-full overflow-hidden flex bg-base-200/45 text-base-content">
        <AdminSidebar />
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <AdminTopbar />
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
