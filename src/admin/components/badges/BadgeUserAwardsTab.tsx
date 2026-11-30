import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Eye,
  Gift,
  RefreshCw,
  RotateCcw,
  UserX,
} from "lucide-react";
import { AdminTableToolbar } from "../AdminTableToolbar";
import { AdminSearch } from "../AdminSearch";
import { AdminFilter } from "../AdminFilter";
import { AdminDataTable, type TableColumn } from "../AdminDataTable";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminConfirmDialog } from "../AdminConfirmDialog";
import { AdminDetailsDrawer } from "../AdminDetailsDrawer";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { AdminEmptyState } from "../AdminEmptyState";
import { BadgeVisual } from "./BadgeVisual";
import { adminApi } from "../../services/adminApi";
import { formatDateTime, getErrorMessage } from "../../utils/formatters";
import { customToast as toast } from "../../../components/toast";
import type { PaginationMeta } from "../../types/admin.types";

interface BadgeUserAwardsTabProps {
  initialStatusFilter?: string;
  onOpenAwardModal: (user?: any) => void;
  onDataChanged: () => Promise<void> | void;
  refreshSignal: number;
}

export const BadgeUserAwardsTab: React.FC<BadgeUserAwardsTabProps> = ({
  initialStatusFilter = "all",
  onOpenAwardModal,
  onDataChanged,
  refreshSignal,
}) => {
  const [awards, setAwards] = useState<any[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);

  const [revokeTarget, setRevokeTarget] = useState<any | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);

  const [inspectUserId, setInspectUserId] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<any | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
    setPage(1);
  }, [initialStatusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [search]);

  const loadAwards = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    try {
      const data = await adminApi.listBadgeAwards(
        {
          page,
          limit: 15,
          search: debouncedSearch || undefined,
          status: statusFilter,
          source: sourceFilter,
          from: fromDate ? new Date(fromDate).toISOString() : undefined,
          to: toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined,
        },
        ctrl.signal,
      );
      setAwards(data.awards || []);
      setPagination(data.pagination);
    } catch (err: any) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
      toast.error(getErrorMessage(err, "Failed to load user badge awards."));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, sourceFilter, fromDate, toDate]);

  useEffect(() => {
    loadAwards();
  }, [loadAwards, refreshSignal]);

  const loadUserProfile = useCallback(async (userId: string) => {
    setInspectUserId(userId);
    setProfileLoading(true);
    try {
      const data = await adminApi.getUserBadgeProfile(userId);
      setUserProfile(data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load user badge profile."));
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const handleRevokeConfirm = async (reason: string) => {
    if (!revokeTarget) return;
    setBusy(true);
    try {
      await adminApi.revokeBadge({
        userId: revokeTarget.userId?._id || revokeTarget.userId,
        badgeId: revokeTarget.badgeId?._id || revokeTarget.badgeId,
        badgeSlug: revokeTarget.badgeSlug,
        reason,
      });
      toast.success("Badge award revoked");
      setRevokeTarget(null);
      await loadAwards();
      if (inspectUserId) await loadUserProfile(inspectUserId);
      await onDataChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to revoke badge."));
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreConfirm = async (reason: string) => {
    if (!restoreTarget) return;
    setBusy(true);
    try {
      await adminApi.restoreBadgeAward(restoreTarget._id, { reason });
      toast.success("Revoked badge award restored");
      setRestoreTarget(null);
      await loadAwards();
      if (inspectUserId) await loadUserProfile(inspectUserId);
      await onDataChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to restore award."));
    } finally {
      setBusy(false);
    }
  };

  const hasFilters = Boolean(
    search.trim() ||
      statusFilter !== "all" ||
      sourceFilter !== "all" ||
      fromDate ||
      toDate,
  );

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setSourceFilter("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const columns: TableColumn<any>[] = [
    {
      key: "user",
      header: "Recipient User",
      render: (row) => (
        <button
          type="button"
          onClick={() => row.userId?._id && loadUserProfile(row.userId._id)}
          className="text-left group flex items-center gap-3 min-w-44"
        >
          <div className="size-9 rounded-full bg-primary/12 text-primary flex items-center justify-center font-bold text-xs uppercase overflow-hidden shrink-0 border border-primary/20">
            {row.userId?.avatar?.url ? (
              <img
                src={row.userId.avatar.url}
                alt={row.userId.fullName}
                className="size-9 object-cover"
              />
            ) : (
              (row.userId?.fullName || "U").slice(0, 2)
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-base-content group-hover:text-primary transition-colors truncate">
              {row.userId?.fullName || "Unknown User"}
            </p>
            <p className="text-xs text-base-content/55 truncate">
              @{row.userId?.username || "—"}
            </p>
          </div>
        </button>
      ),
    },
    {
      key: "badge",
      header: "Badge",
      render: (row) => (
        <div className="flex items-center gap-2.5 min-w-40">
          <div className="size-9 rounded-lg bg-base-200/70 border border-base-300/70 flex items-center justify-center shrink-0">
            <BadgeVisual badge={row.badgeId || { slug: row.badgeSlug }} size="xs" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">
              {row.badgeId?.name || row.badgeSlug}
            </p>
            <p className="text-[11px] font-mono text-base-content/55 truncate">
              {row.badgeSlug}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "source",
      header: "Award Type",
      render: (row) => <AdminStatusBadge status={row.awardSource || "automatic"} />,
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <AdminStatusBadge status={row.isRevoked ? "revoked" : "active"} />
      ),
    },
    {
      key: "actor",
      header: "Awarded / Revoked By",
      render: (row) => (
        <div className="text-xs max-w-48">
          <p className="text-base-content/85 font-medium truncate">
            {row.isRevoked
              ? row.revokedBy?.fullName || "Administrator"
              : row.awardedBy?.fullName || "Achievement Engine"}
          </p>
          <p className="text-[11px] text-base-content/55 truncate">
            {row.isRevoked ? row.revokedReason || "—" : row.awardReason || "—"}
          </p>
        </div>
      ),
    },
    {
      key: "date",
      header: "Award Date",
      render: (row) => (
        <span className="text-xs text-base-content/70 tabular-nums whitespace-nowrap">
          {formatDateTime(row.unlockedAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          {row.userId?._id && (
            <button
              type="button"
              onClick={() => loadUserProfile(row.userId._id)}
              className="btn btn-xs btn-ghost border border-base-300/80 rounded-lg"
              title="Inspect User Achievements"
            >
              <Eye className="size-3.5" />
            </button>
          )}
          {!row.isRevoked ? (
            <button
              type="button"
              onClick={() => setRevokeTarget(row)}
              className="btn btn-xs btn-warning btn-outline rounded-lg"
            >
              <UserX className="size-3" />
              Revoke
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRestoreTarget(row)}
              className="btn btn-xs btn-success btn-outline rounded-lg"
            >
              <RotateCcw className="size-3" />
              Restore
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <AdminTableToolbar
        search={
          <AdminSearch
            value={search}
            onChange={setSearch}
            placeholder="Search user, badge, or reason..."
          />
        }
        filters={
          <>
            <AdminFilter
              label="Status"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
              options={[
                { value: "all", label: "All Awards" },
                { value: "active", label: "Active Only" },
                { value: "revoked", label: "Revoked Only" },
              ]}
            />
            <AdminFilter
              label="Type"
              value={sourceFilter}
              onChange={(v) => {
                setSourceFilter(v);
                setPage(1);
              }}
              options={[
                { value: "all", label: "All Types" },
                { value: "manual", label: "Manual Awards" },
                { value: "automatic", label: "Automatic Awards" },
              ]}
            />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              aria-label="From date"
              className="input input-bordered input-sm rounded-xl bg-base-100 text-xs"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              aria-label="To date"
              className="input input-bordered input-sm rounded-xl bg-base-100 text-xs"
            />
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn btn-sm btn-ghost border border-base-300 rounded-xl gap-1"
              >
                <RotateCcw className="size-3.5" />
                Reset
              </button>
            )}
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={loadAwards}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onOpenAwardModal()}
              className="btn btn-sm btn-primary rounded-xl"
            >
              <Gift className="size-3.5" />
              Award User
            </button>
          </>
        }
      />

      <AdminDataTable
        columns={columns}
        data={awards}
        rowKey={(r) => r._id}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
        emptyTitle="No user badge awards found"
        emptyDescription="No award records match the selected filters."
      />

      <AdminDetailsDrawer
        open={Boolean(inspectUserId)}
        onClose={() => {
          setInspectUserId(null);
          setUserProfile(null);
        }}
        title={userProfile?.user?.fullName || "User Achievement Profile"}
        subtitle={
          userProfile?.user
            ? `@${userProfile.user.username || "—"} • ${userProfile.user.email}`
            : "Loading user records..."
        }
        maxWidthClass="max-w-full sm:max-w-xl lg:max-w-2xl"
        footer={
          userProfile?.user && (
            <button
              type="button"
              onClick={() => onOpenAwardModal(userProfile.user)}
              className="btn btn-sm btn-primary rounded-xl"
            >
              <Gift className="size-3.5" />
              Award Badge to User
            </button>
          )
        }
      >
        {profileLoading || !userProfile ? (
          <AdminLoadingSkeleton cards={2} rows={5} />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="admin-surface-subtle p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
                  Active Badges
                </p>
                <p className="text-xl font-bold tabular-nums mt-1 text-success">
                  {userProfile.summary?.activeCount ?? 0}
                </p>
              </div>
              <div className="admin-surface-subtle p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
                  Revoked
                </p>
                <p className="text-xl font-bold tabular-nums mt-1 text-error">
                  {userProfile.summary?.revokedCount ?? 0}
                </p>
              </div>
              <div className="admin-surface-subtle p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
                  Manual
                </p>
                <p className="text-xl font-bold tabular-nums mt-1 text-primary">
                  {userProfile.summary?.manualCount ?? 0}
                </p>
              </div>
              <div className="admin-surface-subtle p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
                  Automatic
                </p>
                <p className="text-xl font-bold tabular-nums mt-1 text-info">
                  {userProfile.summary?.autoCount ?? 0}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-base-content/65">
                User Badge Records ({userProfile.awards?.length || 0})
              </h4>
              {(userProfile.awards || []).length === 0 ? (
                <AdminEmptyState
                  title="No badges earned yet"
                  description="This user has no active or revoked badge records."
                />
              ) : (
                <div className="divide-y divide-base-300/60 rounded-xl border border-base-300/75 bg-base-100">
                  {userProfile.awards.map((ub: any) => (
                    <div
                      key={ub._id}
                      className="p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="size-10 rounded-xl bg-base-200/70 border border-base-300/70 flex items-center justify-center shrink-0">
                          <BadgeVisual
                            badge={ub.badgeId || { slug: ub.badgeSlug }}
                            size="xs"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs font-bold truncate">
                              {ub.badgeId?.name || ub.badgeSlug}
                            </p>
                            <AdminStatusBadge
                              status={ub.isRevoked ? "revoked" : "active"}
                            />
                            <AdminStatusBadge status={ub.awardSource || "automatic"} />
                          </div>
                          <p className="text-[11px] text-base-content/60 mt-0.5">
                            Unlocked {formatDateTime(ub.unlockedAt)}
                            {ub.isRevoked &&
                              ` • Revoked ${formatDateTime(ub.revokedAt)} (${ub.revokedReason || "—"})`}
                          </p>
                        </div>
                      </div>

                      {!ub.isRevoked ? (
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(ub)}
                          className="btn btn-xs btn-warning btn-outline rounded-lg shrink-0"
                        >
                          <UserX className="size-3" />
                          Revoke
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRestoreTarget(ub)}
                          className="btn btn-xs btn-success btn-outline rounded-lg shrink-0"
                        >
                          <RotateCcw className="size-3" />
                          Restore
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </AdminDetailsDrawer>

      <AdminConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke User Badge"
        description={`Revoke "${revokeTarget?.badgeId?.name || revokeTarget?.badgeSlug}" from ${revokeTarget?.userId?.fullName || "user"}? The historical record is preserved and can be restored later.`}
        confirmLabel="Revoke Badge"
        confirmVariant="warning"
        requireReason
        loading={busy}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleRevokeConfirm}
      />

      <AdminConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore Revoked Badge Award"
        description={`Restore "${restoreTarget?.badgeId?.name || restoreTarget?.badgeSlug}" for ${restoreTarget?.userId?.fullName || "user"}? Previous revocation details (${restoreTarget?.revokedReason || "none"}) remain in history.`}
        confirmLabel="Restore Award"
        confirmVariant="primary"
        requireReason
        reasonLabel="Restoration Reason"
        loading={busy}
        onCancel={() => setRestoreTarget(null)}
        onConfirm={handleRestoreConfirm}
      />
    </div>
  );
};
