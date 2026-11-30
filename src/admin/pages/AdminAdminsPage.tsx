import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  UserPlus,
  Mail,
  RotateCw,
  Trash2,
  Eye,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Copy,
  Loader2,
} from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { AdminInvitationItem, PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminFormField } from "../components/AdminFormField";
import { AdminSearch } from "../components/AdminSearch";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { AdminRoleBadge } from "../components/AdminRoleBadge";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminModal } from "../components/AdminModal";
import { AdminPermissionGate } from "../components/AdminPermissionGate";
import { formatDateTime, formatRelativeTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

const EMAIL_ERROR_HUMAN_MESSAGES: Record<string, string> = {
  EMAIL_NOT_CONFIGURED:
    "Email not configured: set RESEND_API_KEY in server env.",
  EMAIL_KEY_REJECTED:
    "Email key rejected: update RESEND_API_KEY in server env.",
  EMAIL_DOMAIN_NOT_VERIFIED_FOR_KEY:
    "Sending domain not verified for this API key.",
  EMAIL_FROM_INVALID:
    "Invalid sender address configured in EMAIL_FROM.",
  EMAIL_RATE_LIMITED:
    "Email provider rate limit reached. Retry in a moment.",
  EMAIL_PROVIDER_UNAVAILABLE:
    "Email provider temporarily unavailable. Please retry.",
};

function formatHumanEmailError(code?: string | null, fallback?: string | null) {
  if (code && EMAIL_ERROR_HUMAN_MESSAGES[code]) {
    return EMAIL_ERROR_HUMAN_MESSAGES[code];
  }
  return fallback || "Email delivery failed. Check email configuration and retry.";
}

const ASSIGNABLE_ROLES = [
  "admin",
  "user_admin",
  "moderator",
  "support_admin",
  "ai_ops_admin",
  "security_admin",
  "analytics_viewer",
  "super_admin",
];

export const AdminAdminsPage: React.FC = () => {
  const [tab, setTab] = useState<"admins" | "invitations">("admins");
  const [admins, setAdmins] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<AdminInvitationItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoles, setInviteRoles] = useState<string[]>(["moderator"]);
  const [inviteSaving, setInviteSaving] = useState(false);
  const [deliveryWarning, setDeliveryWarning] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [emailHealth, setEmailHealth] = useState<Record<string, any> | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const checkEmailHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const h = await adminApi.getEmailHealth();
      setEmailHealth(h);
    } catch {
      setEmailHealth({
        status: "provider_down",
        message: "Unable to verify email delivery health.",
      });
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    checkEmailHealth();
  }, [checkEmailHealth]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "admins") {
        const data = await adminApi.listAdmins({
          page,
          limit: 20,
          search: search || undefined,
          role: roleFilter || undefined,
          status: statusFilter || undefined,
        });
        setAdmins(data.items || []);
        setPagination(data.pagination);
      } else {
        const data = await adminApi.listAdminInvitations({
          page,
          limit: 20,
          status: statusFilter || undefined,
        });
        setInvitations(data.items || []);
        setPagination(data.pagination);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load administrators."));
    } finally {
      setLoading(false);
    }
  }, [tab, page, search, roleFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => loadData(), 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const toggleInviteRole = (r: string) => {
    if (r === "super_admin") {
      setInviteRoles(["super_admin"]);
      return;
    }
    setInviteRoles((prev) => {
      const clean = prev.filter((x) => x !== "super_admin");
      return clean.includes(r) ? clean.filter((x) => x !== r) : [...clean, r];
    });
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inviteRoles.length === 0) {
      toast.error("Select at least one administrative role.");
      return;
    }
    setInviteSaving(true);
    setDeliveryWarning(null);
    try {
      const res = await adminApi.createAdminInvitation({
        email: inviteEmail.trim(),
        roles: inviteRoles,
      });
      if (res.emailSent) {
        toast.success("Invitation created and delivered via email");
        setInviteOpen(false);
      } else {
        const humanMsg = formatHumanEmailError(
          res.deliveryErrorCode,
          res.operationalBlocker,
        );
        setDeliveryWarning(humanMsg);
        toast.warning("Invitation saved as pending delivery");
      }
      setInviteEmail("");
      setTab("invitations");
      await loadData();
      checkEmailHealth();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setInviteSaving(false);
    }
  };

  const handleResend = async (invitationId: string) => {
    setResendingId(invitationId);
    try {
      const res = await adminApi.resendAdminInvitation(invitationId);
      if (res.emailSent) {
        setDeliveryWarning(null);
        toast.success("Invitation rotated and delivered via email");
      } else {
        const humanMsg = formatHumanEmailError(
          res.deliveryErrorCode,
          res.operationalBlocker || res.deliveryError,
        );
        setDeliveryWarning(humanMsg);
        toast.warning(humanMsg);
      }
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setResendingId(null);
    }
  };

  const handleCopyFallbackLink = async (invitationId: string) => {
    setCopyingId(invitationId);
    try {
      const res = await adminApi.copyAdminInviteLink(invitationId);
      if (res?.inviteUrl && typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(res.inviteUrl);
        toast.success("Single-use invite link copied (shown once, audit logged)");
      } else {
        toast.success("Single-use invite link generated (audit logged)");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to generate fallback invite link."));
    } finally {
      setCopyingId(null);
    }
  };

  const handleCancel = async (invitationId: string) => {
    try {
      await adminApi.cancelAdminInvitation(invitationId);
      toast.success("Invitation revoked");
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const adminCols: TableColumn<any>[] = [
    {
      key: "fullName",
      header: "Administrator",
      render: (a) => (
        <div>
          <Link
            to={`/admin/admins/${a.id}`}
            className="font-semibold text-sm hover:text-primary transition-colors"
          >
            {a.fullName}
          </Link>
          <p className="text-xs text-base-content/55">{a.email}</p>
        </div>
      ),
    },
    {
      key: "roles",
      header: "Assigned Roles",
      render: (a) => (
        <div className="flex flex-wrap gap-1">
          {(a.adminRoles || []).map((r: string) => (
            <AdminRoleBadge key={r} role={r} />
          ))}
        </div>
      ),
    },
    {
      key: "mfa",
      header: "2FA",
      render: (a) => (
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
            a.twoFactorEnabled
              ? "bg-success/12 text-success border-success/25"
              : "bg-warning/12 text-warning border-warning/30"
          }`}
        >
          {a.twoFactorEnabled ? "Enrolled" : "Pending"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (a) => <AdminStatusBadge status={a.status} />,
    },
    {
      key: "lastAdminLoginAt",
      header: "Last Login",
      render: (a) => (
        <span className="text-xs text-base-content/65 tabular-nums">
          {formatRelativeTime(a.lastAdminLoginAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (a) => (
        <Link
          to={`/admin/admins/${a.id}`}
          className="btn btn-ghost btn-xs rounded-lg"
          title="Govern Administrator"
        >
          <Eye className="size-3.5" />
          Manage
        </Link>
      ),
    },
  ];

  const invCols: TableColumn<AdminInvitationItem>[] = [
    {
      key: "email",
      header: "Invitee",
      render: (i) => (
        <div className="text-xs">
          <p className="font-semibold">{i.email}</p>
          <p className="text-base-content/55">
            By {i.invitedBy?.fullName || "Super Admin"}
          </p>
        </div>
      ),
    },
    {
      key: "roles",
      header: "Target Roles",
      render: (i) => (
        <div className="flex flex-wrap gap-1">
          {(i.roles || []).map((r) => (
            <AdminRoleBadge key={r} role={r} />
          ))}
        </div>
      ),
    },
    {
      key: "status",
      header: "State / Delivery",
      render: (i) => {
        const dStatus = i.deliveryStatus || "pending_delivery";
        const badgeCls =
          dStatus === "sent"
            ? "badge-success"
            : dStatus === "pending_delivery"
              ? "badge-warning"
              : "badge-error";
        return (
          <div className="flex flex-col gap-1 items-start max-w-xs">
            <div className="flex items-center gap-1.5">
              <AdminStatusBadge status={i.status} />
              <span className={`badge badge-xs badge-outline ${badgeCls}`}>
                {dStatus}
              </span>
            </div>
            {(i.deliveryError || i.deliveryErrorCode) && dStatus !== "sent" && (
              <p className="text-[11px] text-warning leading-snug">
                {formatHumanEmailError(i.deliveryErrorCode, i.deliveryError)}
                {typeof i.deliveryAttempts === "number" && i.deliveryAttempts > 0
                  ? ` (${i.deliveryAttempts} attempt${i.deliveryAttempts === 1 ? "" : "s"})`
                  : ""}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: "expiresAt",
      header: "Expires",
      render: (i) => (
        <span className="text-xs text-base-content/65 tabular-nums">
          {formatDateTime(i.expiresAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (i) =>
        i.status === "pending" || i.status === "pending_delivery" || i.status === "delivery_failed" ? (
          <AdminPermissionGate requireSuperAdmin>
            <div className="inline-flex gap-1">
              <button
                type="button"
                disabled={resendingId === i.id}
                onClick={() => handleResend(i.id)}
                className="btn btn-ghost btn-xs rounded-lg gap-1"
                title="Rotate token & resend email"
              >
                {resendingId === i.id ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RotateCw className="size-3.5" />
                )}
                <span className="hidden sm:inline">Resend</span>
              </button>
              <button
                type="button"
                disabled={copyingId === i.id}
                onClick={() => handleCopyFallbackLink(i.id)}
                className="btn btn-ghost btn-xs rounded-lg"
                title="Generate & copy single-use invite link (Super Admin only, audit logged)"
              >
                {copyingId === i.id ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Copy className="size-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleCancel(i.id)}
                className="btn btn-ghost btn-xs text-error rounded-lg"
                title="Revoke Invitation"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          </AdminPermissionGate>
        ) : (
          <span className="text-xs text-base-content/40">—</span>
        ),
    },
  ];

  return (
    <div className="admin-page-stack">
      <AdminPageHeader
        title="Administrator Governance"
        description="Manage privileged accounts, multi-role assignments, and cryptographic SHA-256 invitations."
        actions={
          <>
            {emailHealth && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-base-300 bg-base-200/50 px-2.5 py-1 text-xs">
                {emailHealth.status === "healthy" ? (
                  <CheckCircle2 className="size-3.5 text-success shrink-0" />
                ) : (
                  <AlertTriangle
                    className={`size-3.5 shrink-0 ${
                      emailHealth.status === "provider_down"
                        ? "text-error"
                        : "text-warning"
                    }`}
                  />
                )}
                <span className="font-medium">
                  Email:{" "}
                  {emailHealth.status === "healthy"
                    ? "Healthy"
                    : emailHealth.status === "provider_down"
                      ? "Provider down"
                      : "Misconfigured"}
                </span>
                <button
                  type="button"
                  onClick={checkEmailHealth}
                  disabled={healthLoading}
                  className="btn btn-ghost btn-xs px-1.5 rounded-lg"
                  title={emailHealth.message || "Re-check email health"}
                >
                  {healthLoading ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    "Re-check"
                  )}
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <AdminPermissionGate requireSuperAdmin permission="admins.create">
              <button
                type="button"
                onClick={() => {
                  setDeliveryWarning(null);
                  setInviteOpen(true);
                }}
                className="btn btn-primary btn-sm rounded-xl"
              >
                <UserPlus className="size-3.5" />
                Invite Admin
              </button>
            </AdminPermissionGate>
          </>
        }
      />

      {deliveryWarning && (
        <div className="rounded-2xl border border-warning/40 bg-warning/10 p-4 flex items-start gap-3 text-xs">
          <AlertTriangle className="size-4 text-warning shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Email Delivery Blocker</p>
            <p className="text-base-content/75 mt-0.5">{deliveryWarning}</p>
          </div>
        </div>
      )}

      <AdminTableToolbar
        search={
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <div className="tabs tabs-boxed rounded-xl bg-base-200/70 p-1 w-fit">
              <button
                type="button"
                onClick={() => {
                  setTab("admins");
                  setStatusFilter("");
                  setPage(1);
                }}
                className={`tab tab-sm rounded-lg ${tab === "admins" ? "tab-active font-semibold" : ""}`}
              >
                Administrators
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("invitations");
                  setStatusFilter("");
                  setPage(1);
                }}
                className={`tab tab-sm rounded-lg ${
                  tab === "invitations" ? "tab-active font-semibold" : ""
                }`}
              >
                Invitations
              </button>
            </div>
            {tab === "admins" && (
              <AdminSearch
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                placeholder="Search admin name or email..."
              />
            )}
          </div>
        }
        filters={
          <>
            {tab === "admins" && (
              <AdminFilter
                label="Role"
                value={roleFilter}
                onChange={(v) => {
                  setRoleFilter(v);
                  setPage(1);
                }}
                options={[
                  { label: "All Roles", value: "" },
                  ...ASSIGNABLE_ROLES.map((r) => ({ label: r, value: r })),
                ]}
              />
            )}
            <AdminFilter
              label="Status"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
              options={
                tab === "admins"
                  ? [
                      { label: "All Statuses", value: "" },
                      { label: "Active", value: "active" },
                      { label: "Suspended", value: "suspended" },
                      { label: "Deactivated", value: "deactivated" },
                    ]
                  : [
                      { label: "All States", value: "" },
                      { label: "Pending", value: "pending" },
                      { label: "Accepted", value: "accepted" },
                      { label: "Revoked", value: "revoked" },
                    ]
              }
            />
          </>
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={loadData} />
      ) : tab === "admins" ? (
        <AdminDataTable
          columns={adminCols}
          data={admins}
          rowKey={(a) => a.id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No administrators matched filters"
        />
      ) : (
        <AdminDataTable
          columns={invCols}
          data={invitations}
          rowKey={(i) => i.id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No administrative invitations recorded"
        />
      )}

      <AdminModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite New Administrator"
        subtitle="Creates a single-use SHA-256 hashed invitation (requires recipient 2FA to accept)."
      >
        <form onSubmit={handleSendInvite} className="space-y-4 text-sm">
          <AdminFormField label="Target User Email" required>
            <div className="input input-bordered input-sm flex items-center gap-2 rounded-xl">
              <Mail className="size-4 text-base-content/50" />
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="grow"
              />
            </div>
          </AdminFormField>

          <AdminFormField label="Assign Roles" hint="super_admin is exclusive and cannot combine with other roles.">
            <div className="flex flex-wrap gap-1.5 pt-1">
              {ASSIGNABLE_ROLES.map((r) => {
                const selected = inviteRoles.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => toggleInviteRole(r)}
                    className={`btn btn-xs rounded-xl ${
                      selected ? "btn-primary" : "btn-outline border-base-300"
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </AdminFormField>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="btn btn-ghost btn-sm rounded-xl"
            >
              Cancel
            </button>
            <button type="submit" disabled={inviteSaving} className="btn btn-primary btn-sm rounded-xl">
              {inviteSaving && <span className="loading loading-spinner loading-xs" />}
              Create & Send Invitation
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
