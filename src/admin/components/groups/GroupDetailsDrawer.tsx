import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Crown,
  Lock,
  Save,
  ShieldAlert,
  ShieldCheck,
  UserMinus,
  UserX,
} from "lucide-react";
import { AdminDetailsDrawer } from "../AdminDetailsDrawer";
import { AdminStatusBadge } from "../AdminStatusBadge";
import { AdminChart } from "../AdminChart";
import { adminApi } from "../../services/adminApi";
import { formatDateTime, formatRelativeTime, getErrorMessage } from "../../utils/formatters";
import { customToast as toast } from "../../../components/toast";

interface GroupDetailsDrawerProps {
  open: boolean;
  detail: Record<string, any> | null;
  loading: boolean;
  canModerate: boolean;
  isSuperAdmin: boolean;
  onClose: () => void;
  onRefresh: (groupId: string) => Promise<void>;
  onOpenRestrict: (group: Record<string, any>) => void;
}

type DetailTab = "overview" | "members" | "activity" | "config" | "security";

export const GroupDetailsDrawer: React.FC<GroupDetailsDrawerProps> = ({
  open,
  detail,
  loading,
  canModerate,
  isSuperAdmin,
  onClose,
  onRefresh,
  onOpenRestrict,
}) => {
  const [tab, setTab] = useState<DetailTab>("overview");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [groupType, setGroupType] = useState<"private" | "public">("private");
  const [visibility, setVisibility] = useState<"private" | "public" | "hidden">("private");
  const [whoCanSendMessages, setWhoCanSendMessages] = useState<"all" | "admins">("all");
  const [whoCanAddMembers, setWhoCanAddMembers] = useState<"all" | "admins" | "owner">("admins");
  const [whoCanInvite, setWhoCanInvite] = useState<"all" | "admins" | "owner">("admins");
  const [whoCanEditInfo, setWhoCanEditInfo] = useState<"all" | "admins" | "owner">("admins");
  const [savingConfig, setSavingConfig] = useState(false);

  const [transferTarget, setTransferTarget] = useState("");
  const [transferReason, setTransferReason] = useState("");
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

  const group = detail?.group;
  const metrics = detail?.metrics || {};
  const activity = detail?.activity || {};

  useEffect(() => {
    if (!group) return;
    setName(group.name || "");
    setDescription(group.description || "");
    setGroupType(group.groupType || "private");
    setVisibility(group.visibility || "private");
    setWhoCanSendMessages(group.permissions?.whoCanSendMessages || "all");
    setWhoCanAddMembers(group.permissions?.whoCanAddMembers || "admins");
    setWhoCanInvite(group.permissions?.whoCanInvite || "admins");
    setWhoCanEditInfo(group.permissions?.whoCanEditInfo || "admins");
    setTransferTarget("");
    setTransferReason("");
  }, [group]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!group?.id) return;
    setSavingConfig(true);
    try {
      await adminApi.updateGroupConfig(group.id, {
        name,
        description,
        groupType,
        visibility,
        permissions: {
          whoCanSendMessages,
          whoCanAddMembers,
          whoCanInvite,
          whoCanEditInfo,
        },
        reason: "Updated from Super Admin Group Control Panel",
      });
      toast.success("Group configuration updated");
      await onRefresh(group.id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingConfig(false);
    }
  };

  const handleMemberAction = async (
    userId: string,
    action: "remove" | "suspend" | "restore" | "role",
    role?: "admin" | "member",
  ) => {
    if (!group?.id) return;
    setBusyMemberId(userId);
    try {
      await adminApi.manageGroupMember(group.id, userId, action, {
        role,
        reason: `Admin ${action} action from Groups Governance Console`,
      });
      toast.success(`Member ${action} completed`);
      await onRefresh(group.id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleTransferOwnership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!group?.id || !transferTarget || transferReason.trim().length < 3) return;
    setBusyMemberId("transfer");
    try {
      await adminApi.transferGroupOwnership(group.id, transferTarget, transferReason.trim());
      toast.success("Group ownership transferred");
      setTransferTarget("");
      setTransferReason("");
      await onRefresh(group.id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyMemberId(null);
    }
  };

  return (
    <AdminDetailsDrawer
      open={open}
      onClose={onClose}
      title={group?.name || "Group Governance Workspace"}
      subtitle={group?.id ? `ID: ${group.id} · Created ${formatDateTime(group.createdAt)}` : undefined}
      maxWidthClass="max-w-3xl"
    >
      {loading && !group ? (
        <div className="space-y-3 py-6">
          <div className="skeleton h-16 rounded-xl" />
          <div className="skeleton h-28 rounded-xl" />
          <div className="skeleton h-40 rounded-xl" />
        </div>
      ) : !group ? null : (
        <div className="space-y-4 text-xs">
          <div className="admin-surface-subtle p-3 flex flex-wrap items-center justify-between gap-2 text-base-content/80">
            <div className="flex items-center gap-2">
              <Lock className="size-4 text-primary shrink-0" />
              <span>{detail?.e2eeNotice}</span>
            </div>
            {canModerate && (
              <button
                type="button"
                onClick={() => onOpenRestrict(group)}
                className="btn btn-xs btn-outline btn-warning rounded-lg"
              >
                <ShieldAlert className="size-3.5" />
                Restrict Controls
              </button>
            )}
          </div>

          {/* Section Tabs */}
          <div className="tabs tabs-boxed bg-base-200/70 p-1 rounded-xl flex-wrap">
            {(
              [
                { id: "overview", label: "Overview" },
                { id: "members", label: `Members (${group.memberCount ?? 0})` },
                { id: "activity", label: "Activity" },
                { id: "config", label: "Configuration" },
                { id: "security", label: "Audit & Security" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`tab tab-sm rounded-lg ${tab === t.id ? "tab-active font-semibold" : ""}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "overview" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="admin-surface p-3">
                  <span className="text-base-content/55 block">Status</span>
                  <div className="mt-1">
                    <AdminStatusBadge status={group.status} />
                  </div>
                </div>
                <div className="admin-surface p-3">
                  <span className="text-base-content/55 block">Type / Visibility</span>
                  <span className="font-semibold capitalize mt-1 block">
                    {group.groupType} / {group.visibility}
                  </span>
                </div>
                <div className="admin-surface p-3">
                  <span className="text-base-content/55 block">Moderation</span>
                  <span className="badge badge-xs badge-outline mt-1 capitalize">
                    {group.moderationStatus}
                  </span>
                </div>
                <div className="admin-surface p-3">
                  <span className="text-base-content/55 block">Security</span>
                  <span className="badge badge-xs badge-outline mt-1 capitalize">
                    {group.securityStatus}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                <div className="admin-surface p-3">
                  <p className="text-base-content/55">Total Messages</p>
                  <p className="text-base font-bold mt-0.5">{metrics.messageCount ?? 0}</p>
                </div>
                <div className="admin-surface p-3">
                  <p className="text-base-content/55">Encrypted</p>
                  <p className="text-base font-bold mt-0.5">{metrics.encryptedMessageCount ?? 0}</p>
                </div>
                <div className="admin-surface p-3">
                  <p className="text-base-content/55">Pending Invites</p>
                  <p className="text-base font-bold mt-0.5">{metrics.activeInvitesCount ?? 0}</p>
                </div>
                <div className="admin-surface p-3">
                  <p className="text-base-content/55">Pending Reports</p>
                  <p className="text-base font-bold mt-0.5">{metrics.pendingReportsCount ?? 0}</p>
                </div>
              </div>

              <div className="admin-surface p-3.5 space-y-2">
                <p className="font-bold text-sm">Owner & Metadata</p>
                <p>
                  <span className="text-base-content/55">Owner:</span>{" "}
                  {group.owner?._id ? (
                    <Link
                      to={`/admin/users/${group.owner._id}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      {group.owner.fullName} ({group.owner.email})
                    </Link>
                  ) : (
                    "—"
                  )}
                </p>
                <p>
                  <span className="text-base-content/55">Description:</span>{" "}
                  {group.description || "No description provided."}
                </p>
                <p>
                  <span className="text-base-content/55">Last Activity:</span>{" "}
                  {group.lastMessageAt ? formatRelativeTime(group.lastMessageAt) : "No messages yet"}
                </p>
                {group.suspendedReason && (
                  <p className="text-warning">
                    Suspended Reason: {group.suspendedReason}
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === "members" && (
            <div className="space-y-4">
              {isSuperAdmin && (
                <form
                  onSubmit={handleTransferOwnership}
                  className="admin-surface p-3.5 space-y-2.5"
                >
                  <p className="font-bold flex items-center gap-1.5">
                    <Crown className="size-3.5 text-warning" />
                    Secure Ownership Transfer (Super Admin)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={transferTarget}
                      onChange={(e) => setTransferTarget(e.target.value)}
                      className="select select-xs select-bordered rounded-lg"
                    >
                      <option value="">Select new owner...</option>
                      {(group.members || [])
                        .filter((m: any) => !m.isOwner && !m.isGroupSuspended)
                        .map((m: any) => (
                          <option
                            key={String(m.userId?._id || m.userId)}
                            value={String(m.userId?._id || m.userId)}
                          >
                            {m.userId?.fullName || m.userId?.email || String(m.userId)} ({m.role})
                          </option>
                        ))}
                    </select>
                    <input
                      type="text"
                      value={transferReason}
                      onChange={(e) => setTransferReason(e.target.value)}
                      placeholder="Transfer reason (min 3 chars)..."
                      className="input input-xs input-bordered rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!transferTarget || transferReason.trim().length < 3 || busyMemberId === "transfer"}
                    className="btn btn-xs btn-warning rounded-lg"
                  >
                    Transfer Ownership
                  </button>
                </form>
              )}

              <div className="divide-y divide-base-300/60 border border-base-300 rounded-xl px-3 bg-base-100 max-h-96 overflow-y-auto">
                {(group.members || []).map((m: any) => {
                  const uid = String(m.userId?._id || m.userId);
                  return (
                    <div key={uid} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={`/admin/users/${uid}`}
                          className="font-semibold hover:text-primary truncate block"
                        >
                          {m.userId?.fullName || m.userId?.email || uid}
                        </Link>
                        <span className="text-[11px] text-base-content/55">
                          Joined {formatDateTime(m.joinedAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {m.isOwner && (
                          <span className="badge badge-xs badge-warning">Owner</span>
                        )}
                        <span className="badge badge-xs badge-ghost uppercase">{m.role}</span>
                        {m.isGroupSuspended && (
                          <span className="badge badge-xs badge-error">Suspended</span>
                        )}

                        {canModerate && !m.isOwner && (
                          <>
                            <button
                              type="button"
                              disabled={busyMemberId === uid}
                              onClick={() =>
                                handleMemberAction(
                                  uid,
                                  "role",
                                  m.role === "admin" ? "member" : "admin",
                                )
                              }
                              className="btn btn-ghost btn-xs rounded-lg"
                            >
                              {m.role === "admin" ? "Demote" : "Make Admin"}
                            </button>
                            {m.isGroupSuspended ? (
                              <button
                                type="button"
                                disabled={busyMemberId === uid}
                                onClick={() => handleMemberAction(uid, "restore")}
                                className="btn btn-ghost btn-xs text-success rounded-lg"
                              >
                                <ShieldCheck className="size-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busyMemberId === uid}
                                onClick={() => handleMemberAction(uid, "suspend")}
                                className="btn btn-ghost btn-xs text-warning rounded-lg"
                                title="Suspend in group"
                              >
                                <UserX className="size-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyMemberId === uid}
                              onClick={() => handleMemberAction(uid, "remove")}
                              className="btn btn-ghost btn-xs text-error rounded-lg"
                              title="Remove from group"
                            >
                              <UserMinus className="size-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "activity" && (
            <div className="space-y-4">
              <AdminChart
                title="Aggregate Messages Per Day (Last 14 Days)"
                subtitle="Aggregate message volume only — encrypted payloads are never inspected"
                data={(activity.messagesPerDay || []).map((p: any) => ({
                  label: p.date.slice(5),
                  value: p.count,
                }))}
                primaryLabel="Messages"
                height={170}
              />
              <AdminChart
                title="New Members Joined Per Day (Last 14 Days)"
                data={(activity.membersJoinedPerDay || []).map((p: any) => ({
                  label: p.date.slice(5),
                  value: p.count,
                }))}
                primaryLabel="Members"
                height={150}
              />
            </div>
          )}

          {tab === "config" && (
            <form onSubmit={handleSaveConfig} className="admin-surface p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="form-control">
                  <span className="label-text text-xs mb-1">Group Name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={!canModerate}
                    className="input input-sm input-bordered rounded-xl"
                  />
                </label>
                <label className="form-control">
                  <span className="label-text text-xs mb-1">Group Type</span>
                  <select
                    value={groupType}
                    onChange={(e) => setGroupType(e.target.value as "private" | "public")}
                    disabled={!canModerate}
                    className="select select-sm select-bordered rounded-xl"
                  >
                    <option value="private">Private</option>
                    <option value="public">Public</option>
                  </select>
                </label>
                <label className="form-control">
                  <span className="label-text text-xs mb-1">Visibility</span>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as any)}
                    disabled={!canModerate}
                    className="select select-sm select-bordered rounded-xl"
                  >
                    <option value="private">Private</option>
                    <option value="public">Public</option>
                    <option value="hidden">Hidden</option>
                  </select>
                </label>
                <label className="form-control">
                  <span className="label-text text-xs mb-1">Who Can Send Messages</span>
                  <select
                    value={whoCanSendMessages}
                    onChange={(e) => setWhoCanSendMessages(e.target.value as any)}
                    disabled={!canModerate}
                    className="select select-sm select-bordered rounded-xl"
                  >
                    <option value="all">All Members</option>
                    <option value="admins">Admins Only</option>
                  </select>
                </label>
                <label className="form-control">
                  <span className="label-text text-xs mb-1">Who Can Add Members</span>
                  <select
                    value={whoCanAddMembers}
                    onChange={(e) => setWhoCanAddMembers(e.target.value as any)}
                    disabled={!canModerate}
                    className="select select-sm select-bordered rounded-xl"
                  >
                    <option value="all">All Members</option>
                    <option value="admins">Admins Only</option>
                    <option value="owner">Owner Only</option>
                  </select>
                </label>
                <label className="form-control">
                  <span className="label-text text-xs mb-1">Who Can Invite</span>
                  <select
                    value={whoCanInvite}
                    onChange={(e) => setWhoCanInvite(e.target.value as any)}
                    disabled={!canModerate}
                    className="select select-sm select-bordered rounded-xl"
                  >
                    <option value="all">All Members</option>
                    <option value="admins">Admins Only</option>
                    <option value="owner">Owner Only</option>
                  </select>
                </label>
                <label className="form-control sm:col-span-2">
                  <span className="label-text text-xs mb-1">Who Can Edit Group Info</span>
                  <select
                    value={whoCanEditInfo}
                    onChange={(e) => setWhoCanEditInfo(e.target.value as any)}
                    disabled={!canModerate}
                    className="select select-sm select-bordered rounded-xl"
                  >
                    <option value="all">All Members</option>
                    <option value="admins">Admins Only</option>
                    <option value="owner">Owner Only</option>
                  </select>
                </label>
              </div>
              <label className="form-control">
                <span className="label-text text-xs mb-1">Description</span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={!canModerate}
                  className="textarea textarea-bordered rounded-xl text-xs"
                />
              </label>
              {canModerate && (
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="btn btn-sm btn-primary rounded-xl gap-1.5"
                >
                  <Save className="size-3.5" />
                  {savingConfig ? "Saving..." : "Save Governance Configuration"}
                </button>
              )}
            </form>
          )}

          {tab === "security" && (
            <div className="space-y-4">
              <div>
                <h4 className="font-bold mb-2 flex items-center gap-1.5">
                  <ShieldAlert className="size-3.5 text-warning" />
                  Security Events ({detail?.recentSecurityEvents?.length || 0})
                </h4>
                {(detail?.recentSecurityEvents || []).length === 0 ? (
                  <p className="text-base-content/55 p-3 rounded-xl bg-base-200/40">
                    No security events recorded for this group.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {detail.recentSecurityEvents.map((ev: any) => (
                      <div
                        key={String(ev._id)}
                        className="p-2.5 rounded-lg bg-base-200/40 border border-base-300/60 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-semibold">{ev.label || ev.type}</span>
                          <span className="badge badge-xs badge-outline ml-2">{ev.severity}</span>
                        </div>
                        <span className="text-[11px] text-base-content/55">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-bold mb-2 flex items-center gap-1.5">
                  <Activity className="size-3.5 text-primary" />
                  Immutable Audit History ({detail?.recentAuditLogs?.length || 0})
                </h4>
                {(detail?.recentAuditLogs || []).length === 0 ? (
                  <p className="text-base-content/55 p-3 rounded-xl bg-base-200/40">
                    No audit logs recorded for this group.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {detail.recentAuditLogs.map((log: any) => (
                      <div
                        key={String(log._id)}
                        className="p-2.5 rounded-lg bg-base-200/40 border border-base-300/60 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-semibold">{log.action}</span>
                          <span className="text-base-content/60 ml-2">
                            by {log.actorId?.fullName || "Admin"} — {log.reason}
                          </span>
                        </div>
                        <span className="text-[11px] text-base-content/55 shrink-0">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </AdminDetailsDrawer>
  );
};
