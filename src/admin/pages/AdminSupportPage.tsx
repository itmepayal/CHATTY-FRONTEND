import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LifeBuoy, Eye, ShieldAlert, KeyRound, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { AdminUserItem, ModerationReportItem } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminSearch } from "../components/AdminSearch";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatDateTime, formatRelativeTime, getErrorMessage } from "../utils/formatters";

export const AdminSupportPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();
  const canReadUsers = hasPermission("users.read");
  const canReadReports = hasPermission("reports.read");
  const canReadSessions = hasPermission("sessions.read");

  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [reports, setReports] = useState<ModerationReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSupportDesk = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, reportsRes] = await Promise.all([
        canReadUsers
          ? adminApi.listUsers({ page: 1, limit: 12, search: search || undefined })
          : Promise.resolve({ items: [] }),
        canReadReports
          ? adminApi.listReports({ page: 1, limit: 12 })
          : Promise.resolve({ items: [] }),
      ]);
      setUsers(usersRes.items || []);
      setReports(reportsRes.items || []);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load support workspace."));
    } finally {
      setLoading(false);
    }
  }, [canReadReports, canReadUsers, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSupportDesk();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadSupportDesk]);

  if (loading && users.length === 0 && reports.length === 0) {
    return <AdminLoadingSkeleton cards={3} rows={6} />;
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Support Desk"
        description="Read-only account lookup, status verification, login session inspection, and abuse ticket visibility."
        badge={
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-info/12 text-info border border-info/25">
            <LifeBuoy className="size-3" />
            Read-Only Scope
          </span>
        }
        actions={
          <button
            type="button"
            onClick={loadSupportDesk}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={loadSupportDesk} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {canReadUsers && (
            <div className="admin-surface p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-base-300/60">
                <h2 className="text-sm font-bold text-base-content">
                  User Account Lookup
                </h2>
                {canReadSessions && (
                  <Link
                    to="/admin/sessions"
                    className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <KeyRound className="size-3" />
                    Inspect Sessions
                  </Link>
                )}
              </div>

              <AdminSearch
                value={search}
                onChange={setSearch}
                placeholder="Search user by name, email, or username..."
                className="w-full sm:w-full"
              />

              <div className="divide-y divide-base-300/60">
                {users.length === 0 ? (
                  <p className="text-xs text-base-content/55 py-8 text-center">
                    No matching accounts found.
                  </p>
                ) : (
                  users.map((u) => (
                    <div
                      key={u.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{u.fullName}</p>
                        <p className="text-[11px] text-base-content/55 truncate">
                          {u.email} • Joined {formatDateTime(u.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <AdminStatusBadge status={u.status} />
                        <Link
                          to={`/admin/users/${u.id}`}
                          className="btn btn-ghost btn-xs rounded-lg"
                          title="Inspect Read-Only Details"
                        >
                          <Eye className="size-3.5" />
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {canReadReports && (
            <div className="admin-surface p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-base-300/60">
                <h2 className="text-sm font-bold text-base-content flex items-center gap-1.5">
                  <ShieldAlert className="size-4 text-warning" />
                  Support & Moderation Queue
                </h2>
                <Link to="/admin/moderation" className="text-xs font-medium text-primary hover:underline">
                  Full Queue
                </Link>
              </div>

              <div className="divide-y divide-base-300/60">
                {reports.length === 0 ? (
                  <p className="text-xs text-base-content/55 py-8 text-center">
                    No support or abuse reports recorded.
                  </p>
                ) : (
                  reports.map((r) => (
                    <Link
                      key={r.id || r._id}
                      to={`/admin/moderation/${r.id || r._id}`}
                      className="py-2.5 flex items-center justify-between gap-2 hover:bg-base-200/45 rounded-xl px-2 -mx-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate capitalize">
                          {r.reason.replace(/_/g, " ")} •{" "}
                          {r.reportedUserId?.fullName || "Account"}
                        </p>
                        <p className="text-[11px] text-base-content/55 truncate">
                          Submitted {formatRelativeTime(r.createdAt)}
                        </p>
                      </div>
                      <AdminStatusBadge status={r.status} />
                    </Link>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
