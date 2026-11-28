import React, { useCallback, useEffect, useState } from "react";
import { Clock, Eye, Heart, Trash2, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import type { PaginationMeta } from "../types/admin.types";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminTableToolbar } from "../components/AdminTableToolbar";
import { AdminStatCard } from "../components/AdminStatCard";
import { AdminFilter } from "../components/AdminFilter";
import { AdminDataTable, type TableColumn } from "../components/AdminDataTable";
import { AdminErrorState } from "../components/AdminErrorState";
import { AdminConfirmDialog } from "../components/AdminConfirmDialog";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { formatDateTime, getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminStoriesPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();

  const [items, setItems] = useState<any[]>([]);
  const [summary, setSummary] = useState<Record<string, any>>({});
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mediaType, setMediaType] = useState("");
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadStories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listStories({
        page,
        limit: 20,
        mediaType: mediaType || undefined,
      });
      setItems(data.items || []);
      setSummary(data.summary || {});
      setPagination(data.pagination);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load active stories."));
    } finally {
      setLoading(false);
    }
  }, [page, mediaType]);

  useEffect(() => {
    loadStories();
  }, [loadStories]);

  const handleDelete = async (reason: string) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteStory(deleteTarget.id, reason);
      toast.success("Story removed and audited");
      setDeleteTarget(null);
      await loadStories();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const columns: TableColumn<any>[] = [
    {
      key: "author",
      header: "Author",
      render: (s) => (
        <div className="text-xs">
          <p className="font-semibold">{s.userId?.fullName || "Unknown"}</p>
          <p className="text-base-content/55">{s.userId?.email}</p>
        </div>
      ),
    },
    {
      key: "mediaType",
      header: "Media Type",
      render: (s) => (
        <span className="badge badge-sm badge-ghost capitalize font-medium">{s.mediaType}</span>
      ),
    },
    {
      key: "preview",
      header: "Content / Caption",
      render: (s) => (
        <p className="text-xs max-w-xs truncate">
          {s.caption || s.textContent || s.mediaUrl || "—"}
        </p>
      ),
    },
    {
      key: "engagement",
      header: "Engagement",
      render: (s) => (
        <span className="tabular-nums text-xs">
          <strong>{s.viewsCount}</strong> views • <strong>{s.reactionsCount}</strong> reactions
        </span>
      ),
    },
    {
      key: "expiresAt",
      header: "Expires",
      render: (s) => (
        <span className="text-xs text-base-content/65 tabular-nums">
          {formatDateTime(s.expiresAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (s) =>
        hasPermission("stories.delete") ? (
          <button
            type="button"
            onClick={() => setDeleteTarget(s)}
            className="btn btn-ghost btn-xs text-error rounded-lg"
            title="Remove Story"
          >
            <Trash2 className="size-3.5" />
          </button>
        ) : (
          <span className="text-xs text-base-content/40">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Stories Moderation"
        description={summary.expiredNote || "Only active non-expired stories within 24h TTL window."}
        actions={
          <button
            type="button"
            onClick={loadStories}
            disabled={loading}
            className="btn btn-sm btn-outline border-base-300 rounded-xl"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <AdminStatCard
          title="Active 24h Stories"
          value={summary.totalActive ?? 0}
          icon={<Clock className="size-5" />}
          accent="primary"
        />
        <AdminStatCard
          title="Total Views"
          value={summary.totalViews ?? 0}
          icon={<Eye className="size-5" />}
          accent="info"
        />
        <AdminStatCard
          title="Total Reactions"
          value={summary.totalReactions ?? 0}
          icon={<Heart className="size-5" />}
          accent="secondary"
        />
      </div>

      <AdminTableToolbar
        filters={
          <AdminFilter
            label="Media Type"
            value={mediaType}
            onChange={(v) => {
              setMediaType(v);
              setPage(1);
            }}
            options={[
              { label: "All Media", value: "" },
              { label: "Image", value: "image" },
              { label: "Video", value: "video" },
              { label: "Text", value: "text" },
            ]}
          />
        }
      />

      {error ? (
        <AdminErrorState message={error} onRetry={loadStories} />
      ) : (
        <AdminDataTable
          columns={columns}
          data={items}
          rowKey={(s) => s.id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No active stories"
        />
      )}

      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Active Story?"
        description="Deletes the story record and purges uploaded Cloudinary asset immediately."
        confirmLabel="Delete Story"
        confirmVariant="error"
        requireReason
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
