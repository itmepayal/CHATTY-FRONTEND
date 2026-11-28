import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, LogOut, X, ArrowLeft, PanelLeftClose } from "lucide-react";
import { ChattyLogo } from "../../components/common/ChattyLogo.jsx";
import { useAdminStore } from "../stores/useAdminStore";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { ADMIN_NAV_GROUPS, canViewNavItem } from "../config/adminNav";

export const AdminSidebar: React.FC = () => {
  const navigate = useNavigate();
  const adminUser = useAdminStore((s) => s.adminUser);
  const logoutAdmin = useAdminStore((s) => s.logoutAdmin);
  const collapsed = useAdminStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAdminStore((s) => s.toggleSidebar);
  const mobileOpen = useAdminStore((s) => s.mobileSidebarOpen);
  const setMobileOpen = useAdminStore((s) => s.setMobileSidebarOpen);
  const { hasPermission, adminRoles } = useAdminPermission();

  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const toggleSection = (section: string) => {
    setCollapsedSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const handleLogout = async () => {
    await logoutAdmin();
    navigate("/admin/login", { replace: true });
  };

  const renderContent = (isMobile: boolean) => {
    const isIconOnly = collapsed && !isMobile;

    return (
      <div className="flex flex-col h-full min-h-0 bg-base-100 border-r border-base-300/80 select-none overflow-hidden">
        {/* A. Fixed Sidebar Header */}
        <div
          className={`flex-none h-14 px-3.5 flex items-center border-b border-base-300/80 ${
            isIconOnly ? "justify-center" : "justify-between gap-2"
          }`}
        >
          <NavLink
            to="/admin/dashboard"
            onClick={() => isMobile && setMobileOpen(false)}
            className="flex items-center gap-2.5 min-w-0 admin-focus-ring rounded-xl"
            title={isIconOnly ? "CHATTY Enterprise Admin" : undefined}
          >
            <div className="size-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <ChattyLogo className="size-5" animated={false} />
            </div>
            {!isIconOnly && (
              <div className="min-w-0 leading-tight">
                <p className="font-bold text-sm tracking-tight text-base-content truncate">
                  CHATTY
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-primary truncate">
                  Enterprise Admin
                </p>
              </div>
            )}
          </NavLink>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="btn btn-ghost btn-xs btn-circle shrink-0"
              aria-label="Close navigation menu"
            >
              <X className="size-4" />
            </button>
          ) : (
            !isIconOnly && (
              <button
                type="button"
                onClick={toggleSidebar}
                className="btn btn-ghost btn-xs btn-square rounded-lg text-base-content/55 hover:text-base-content shrink-0"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <PanelLeftClose className="size-3.5" />
              </button>
            )
          )}
        </div>

        {/* B. Independently Scrollable Sidebar Navigation */}
        <nav
          aria-label="Admin sidebar navigation"
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-2.5 py-3 space-y-3"
        >
          {ADMIN_NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) =>
              canViewNavItem(item, hasPermission),
            );
            if (visibleItems.length === 0) return null;

            const isSectionClosed = !isIconOnly && Boolean(collapsedSections[group.section]);

            return (
              <div key={group.section} className="space-y-1">
                {!isIconOnly && (
                  <button
                    type="button"
                    onClick={() => toggleSection(group.section)}
                    aria-expanded={!isSectionClosed}
                    className="w-full px-2.5 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-base-content/45 hover:text-base-content/75 transition-colors cursor-pointer"
                  >
                    <span className="truncate">{group.section}</span>
                    <ChevronDown
                      className={`size-3 shrink-0 transition-transform duration-150 ${
                        isSectionClosed ? "-rotate-90" : ""
                      }`}
                    />
                  </button>
                )}

                <AnimatePresence initial={false}>
                  {!isSectionClosed && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className="space-y-0.5 overflow-hidden"
                    >
                      {visibleItems.map((item) => (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => isMobile && setMobileOpen(false)}
                          title={isIconOnly ? item.label : undefined}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-[13px] transition-all admin-focus-ring ${
                              isActive
                                ? "bg-primary/12 text-primary font-semibold border border-primary/20 shadow-2xs"
                                : "text-base-content/70 hover:bg-base-200/75 hover:text-base-content border border-transparent"
                            } ${isIconOnly ? "justify-center px-2" : ""}`
                          }
                        >
                          <span className="shrink-0">{item.icon}</span>
                          {!isIconOnly && <span className="truncate">{item.label}</span>}
                        </NavLink>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </nav>

        {/* C. Pinned Bottom Admin Profile & Logout Footer */}
        <div className="flex-none p-2.5 border-t border-base-300/80 space-y-2 bg-base-200/30">
          {adminUser && (
            <div
              className={`rounded-xl bg-base-100 border border-base-300/70 flex items-center ${
                isIconOnly ? "justify-center p-1.5" : "gap-2.5 px-2.5 py-2"
              }`}
              title={
                isIconOnly
                  ? `${adminUser.fullName} (${adminRoles[0]?.replace(/_/g, " ") || "admin"})`
                  : undefined
              }
            >
              <div className="size-8 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-xs uppercase shrink-0">
                {adminUser.fullName?.slice(0, 2) || "AD"}
              </div>
              {!isIconOnly && (
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="text-xs font-semibold text-base-content truncate">
                    {adminUser.fullName}
                  </p>
                  <p className="text-[10px] text-primary font-medium uppercase tracking-wider truncate">
                    {adminRoles[0]?.replace(/_/g, " ") || "admin"}
                    {adminRoles.length > 1 ? ` +${adminRoles.length - 1}` : ""}
                  </p>
                </div>
              )}
            </div>
          )}

          <div
            className={`flex items-center gap-1.5 ${
              isIconOnly ? "flex-col" : "flex-row"
            }`}
          >
            <NavLink
              to="/chat"
              className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-base-content/75 hover:bg-base-200 hover:text-base-content transition-colors admin-focus-ring ${
                isIconOnly ? "w-full justify-center px-2" : "flex-1 min-w-0"
              }`}
              title="Back to Chatty App"
            >
              <ArrowLeft className="size-4 shrink-0" />
              {!isIconOnly && <span className="truncate">Chatty App</span>}
            </NavLink>

            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className={`btn btn-ghost btn-xs text-error hover:bg-error/10 rounded-xl ${
                isIconOnly ? "w-full justify-center py-1.5" : "px-2.5 h-8 shrink-0"
              }`}
              aria-label="Sign Out"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 64 : 256 }}
        transition={{ duration: 0.2, ease: "easeInOut" }}
        className="hidden lg:flex flex-col shrink-0 h-full min-h-0 overflow-hidden"
      >
        {renderContent(false)}
      </motion.aside>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 lg:hidden flex"
          >
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 360 }}
              className="relative z-10 w-72 max-w-[85vw] h-full min-h-0 overflow-hidden"
            >
              {renderContent(true)}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
