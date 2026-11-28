import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Bell,
  Sun,
  Moon,
  LogOut,
  Wifi,
  WifiOff,
  ArrowLeft,
  ShieldCheck,
  Search,
  CornerDownLeft,
  Users,
  X,
} from "lucide-react";
import { useAdminStore } from "../stores/useAdminStore";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { ADMIN_NAV_GROUPS, canViewNavItem } from "../config/adminNav";
import { adminApi } from "../services/adminApi";
import type { AdminUserItem } from "../types/admin.types";
import { AdminBreadcrumbs } from "./AdminBreadcrumbs";
import { AdminRoleBadge } from "./AdminRoleBadge";
import { AdminThemeSelector } from "./AdminThemeSelector";
import { useAppearanceStore } from "../../store/useAppearanceStore.js";
import { isThemeDark } from "../../config/appearance.config.js";
import {
  applyAndPersistChattyTheme,
  getActiveChattyTheme,
} from "../utils/themeSync";
import { formatRelativeTime } from "../utils/formatters";

export const AdminTopbar: React.FC = () => {
  const navigate = useNavigate();

  const adminUser = useAdminStore((s) => s.adminUser);
  const sidebarCollapsed = useAdminStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAdminStore((s) => s.toggleSidebar);
  const setMobileSidebarOpen = useAdminStore((s) => s.setMobileSidebarOpen);
  const socketConnected = useAdminStore((s) => s.socketConnected);
  const realtimeEvents = useAdminStore((s) => s.realtimeEvents);
  const unreadAlertsCount = useAdminStore((s) => s.unreadAlertsCount);
  const clearUnreadAlerts = useAdminStore((s) => s.clearUnreadAlerts);
  const logoutAdmin = useAdminStore((s) => s.logoutAdmin);
  const { adminRoles, permissions, hasPermission } = useAdminPermission();

  const storeTheme = useAppearanceStore((s) => s.appearance?.theme);
  const [localTheme, setLocalTheme] = useState<string>(() => getActiveChattyTheme());

  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [userMatches, setUserMatches] = useState<AdminUserItem[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const alertsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (storeTheme && storeTheme !== localTheme) {
      setLocalTheme(storeTheme);
    }
  }, [storeTheme, localTheme]);

  const isDark = isThemeDark(localTheme);
  const canReadUsers = hasPermission("users.read");

  const permittedRoutes = useMemo(() => {
    return ADMIN_NAV_GROUPS.flatMap((group) =>
      group.items
        .filter((item) => canViewNavItem(item, hasPermission))
        .map((item) => ({ ...item, section: group.section })),
    );
  }, [hasPermission]);

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return permittedRoutes.slice(0, 8);
    return permittedRoutes.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        r.section.toLowerCase().includes(q) ||
        (r.keywords && r.keywords.toLowerCase().includes(q)),
    );
  }, [permittedRoutes, query]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setAlertsOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

  useEffect(() => {
    if (!searchOpen) {
      setQuery("");
      setUserMatches([]);
      return;
    }
    const timer = setTimeout(() => searchInputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen || !canReadUsers) {
      setUserMatches([]);
      return;
    }
    const q = query.trim();
    if (q.length < 2) {
      setUserMatches([]);
      return;
    }
    let cancelled = false;
    setSearchingUsers(true);
    const timer = setTimeout(async () => {
      try {
        const res = await adminApi.listUsers({ search: q, limit: 5, page: 1 });
        if (!cancelled) setUserMatches(res.items || []);
      } catch {
        if (!cancelled) setUserMatches([]);
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchOpen, query, canReadUsers]);

  useEffect(() => {
    if (!alertsOpen && !profileOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (alertsOpen && alertsRef.current && !alertsRef.current.contains(target)) {
        setAlertsOpen(false);
      }
      if (profileOpen && profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [alertsOpen, profileOpen]);

  const handleToggleDarkLight = () => {
    const next = isDark ? "light" : "dark";
    applyAndPersistChattyTheme(next);
    setLocalTheme(next);
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    await logoutAdmin();
    navigate("/admin/login", { replace: true });
  };

  const navigateFromSearch = (to: string) => {
    setSearchOpen(false);
    navigate(to);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (filteredRoutes.length > 0) {
      navigateFromSearch(filteredRoutes[0].to);
    } else if (userMatches.length > 0) {
      navigateFromSearch(`/admin/users/${userMatches[0].id}`);
    }
  };

  return (
    <>
      <header className="shrink-0 sticky top-0 z-30 h-14 bg-base-100/95 backdrop-blur-md border-b border-base-300/80 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="btn btn-ghost btn-sm btn-square lg:hidden rounded-xl"
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            className="hidden lg:inline-flex btn btn-ghost btn-sm btn-square rounded-xl"
            aria-label="Toggle sidebar width"
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>

          <AdminBreadcrumbs />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="btn btn-ghost btn-sm rounded-xl border border-base-300/80 bg-base-200/45 hover:bg-base-200 px-2.5 gap-2 text-xs text-base-content/70 font-normal"
            aria-label="Open quick jump and search"
          >
            <Search className="size-3.5 shrink-0" />
            <span className="hidden md:inline">Quick Jump...</span>
            <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono rounded bg-base-100 border border-base-300 text-base-content/60">
              Ctrl K
            </kbd>
          </button>

          <div
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
              socketConnected
                ? "bg-success/10 text-success border-success/25"
                : "bg-base-200 text-base-content/55 border-base-300"
            }`}
            title="Realtime /admin Socket.IO connection"
          >
            {socketConnected ? (
              <Wifi className="size-3.5" />
            ) : (
              <WifiOff className="size-3.5" />
            )}
            <span>{socketConnected ? "Live" : "Offline"}</span>
          </div>

          <button
            type="button"
            onClick={handleToggleDarkLight}
            className="btn btn-ghost btn-sm btn-circle"
            title={`Switch to ${isDark ? "light" : "dark"} mode`}
            aria-label="Toggle light or dark mode"
          >
            {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          <AdminThemeSelector
            currentTheme={localTheme}
            onThemeChange={setLocalTheme}
          />

          <div className="relative" ref={alertsRef}>
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                setAlertsOpen((prev) => !prev);
                clearUnreadAlerts();
              }}
              className="btn btn-ghost btn-sm btn-circle relative"
              aria-label="Realtime Admin Notifications"
              aria-expanded={alertsOpen}
            >
              <Bell className="size-4" />
              {unreadAlertsCount > 0 && (
                <span className="badge badge-primary badge-xs absolute -top-0.5 -right-0.5 tabular-nums">
                  {unreadAlertsCount > 9 ? "9+" : unreadAlertsCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {alertsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: "easeOut" }}
                  className="fixed sm:absolute right-2 sm:right-0 top-15 sm:top-full sm:mt-2 w-[calc(100vw-16px)] sm:w-80 rounded-2xl bg-base-100 border border-base-300 shadow-2xl z-50 overflow-hidden"
                >
                  <div className="px-4 py-2.5 border-b border-base-300/80 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-base-content/70">
                      Live Admin Events
                    </span>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-xs text-primary hover:underline"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-base-300/60">
                    {realtimeEvents.length === 0 ? (
                      <p className="p-5 text-xs text-center text-base-content/60">
                        No live /admin Socket.IO events received in this session yet.
                      </p>
                    ) : (
                      realtimeEvents.slice(0, 12).map((evt) => (
                        <div key={evt.id} className="px-4 py-2.5 text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-primary truncate">
                              {evt.event}
                            </span>
                            <span className="text-[10px] text-base-content/50 shrink-0">
                              {formatRelativeTime(evt.receivedAt)}
                            </span>
                          </div>
                          <p className="text-base-content/70 truncate font-mono text-[11px]">
                            {JSON.stringify(evt.payload)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setAlertsOpen(false);
                setProfileOpen((prev) => !prev);
              }}
              className="btn btn-ghost btn-sm rounded-xl gap-2 px-2"
              aria-label="Administrator profile menu"
              aria-expanded={profileOpen}
              aria-haspopup="menu"
            >
              <div className="size-7 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-xs uppercase shrink-0">
                {adminUser?.fullName?.slice(0, 2) || "AD"}
              </div>
              <div className="hidden md:block text-left leading-tight">
                <p className="text-xs font-semibold text-base-content truncate max-w-28">
                  {adminUser?.fullName || "Administrator"}
                </p>
                <p className="text-[10px] text-base-content/55 tabular-nums">
                  {permissions.length} perms
                </p>
              </div>
            </button>

            <AnimatePresence>
              {profileOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: "easeOut" }}
                  role="menu"
                  className="fixed sm:absolute right-2 sm:right-0 top-15 sm:top-full sm:mt-2 p-3 shadow-2xl bg-base-100 border border-base-300 rounded-2xl w-[calc(100vw-16px)] max-w-64 space-y-2.5 z-50"
                >
                  <div className="space-y-1.5 pb-2 border-b border-base-300/70">
                    <p className="text-xs font-bold text-base-content truncate">
                      {adminUser?.fullName}
                    </p>
                    <p className="text-[11px] text-base-content/60 truncate">
                      {adminUser?.email}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {adminRoles.map((r) => (
                        <AdminRoleBadge key={r} role={r} />
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Link
                      to="/admin/dashboard"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-medium hover:bg-base-200 transition-colors"
                    >
                      <ShieldCheck className="size-3.5 text-primary" />
                      Console Overview
                    </Link>
                    <Link
                      to="/chat"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-medium hover:bg-base-200 transition-colors"
                    >
                      <ArrowLeft className="size-3.5" />
                      Return to Chatty App
                    </Link>
                  </div>
                  <div className="pt-1 border-t border-base-300/70">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-error font-semibold hover:bg-error/10 transition-colors cursor-pointer"
                    >
                      <LogOut className="size-3.5" />
                      Sign Out
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      {/* Permission-Aware Command Palette & Quick User Lookup */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4 bg-black/55 backdrop-blur-xs"
          >
            <div
              className="fixed inset-0"
              onClick={() => setSearchOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: -6 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              role="dialog"
              aria-modal="true"
              aria-label="Quick command search"
              className="relative z-10 w-full max-w-xl rounded-2xl bg-base-100 border border-base-300 shadow-2xl overflow-hidden"
            >
              <form
                onSubmit={handleSearchSubmit}
                className="flex items-center gap-2.5 px-4 py-3 border-b border-base-300/80"
              >
                <Search className="size-4 text-base-content/50 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    canReadUsers
                      ? "Jump to admin page or search users (2+ chars)..."
                      : "Jump to permitted admin pages..."
                  }
                  className="flex-1 bg-transparent text-sm outline-none placeholder:text-base-content/45"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="btn btn-ghost btn-xs btn-circle"
                  aria-label="Close search"
                >
                  <X className="size-3.5" />
                </button>
              </form>

              <div className="max-h-80 overflow-y-auto p-2 space-y-3">
                {filteredRoutes.length > 0 && (
                  <div>
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-base-content/45">
                      Permitted Views
                    </p>
                    <div className="space-y-0.5">
                      {filteredRoutes.map((route) => (
                        <button
                          key={route.to}
                          type="button"
                          onClick={() => navigateFromSearch(route.to)}
                          className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left text-xs hover:bg-base-200/75 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="text-primary shrink-0">{route.icon}</span>
                            <span className="font-medium text-base-content truncate">
                              {route.label}
                            </span>
                            <span className="text-[11px] text-base-content/45 truncate">
                              {route.section}
                            </span>
                          </span>
                          <CornerDownLeft className="size-3 text-base-content/35 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {canReadUsers && query.trim().length >= 2 && (
                  <div>
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-base-content/45">
                      User Accounts {searchingUsers ? "• Searching..." : ""}
                    </p>
                    {userMatches.length === 0 && !searchingUsers ? (
                      <p className="px-2.5 py-2 text-xs text-base-content/50">
                        No users found for "{query.trim()}".
                      </p>
                    ) : (
                      <div className="space-y-0.5">
                        {userMatches.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => navigateFromSearch(`/admin/users/${u.id}`)}
                            className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left text-xs hover:bg-base-200/75 transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Users className="size-3.5 text-info shrink-0" />
                              <span className="font-medium text-base-content truncate">
                                {u.fullName}
                              </span>
                              <span className="text-[11px] text-base-content/55 truncate">
                                {u.email}
                              </span>
                            </span>
                            <span className="badge badge-xs badge-ghost capitalize shrink-0">
                              {u.status}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {filteredRoutes.length === 0 &&
                  (!canReadUsers || query.trim().length < 2 || (!searchingUsers && userMatches.length === 0)) && (
                    <p className="p-6 text-xs text-center text-base-content/50">
                      No matching permitted views or accounts found.
                    </p>
                  )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
