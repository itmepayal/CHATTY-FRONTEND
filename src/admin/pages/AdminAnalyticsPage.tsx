import React, { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminChart } from "../components/AdminChart";
import { AdminFilter } from "../components/AdminFilter";
import { AdminLoadingSkeleton } from "../components/AdminLoadingSkeleton";
import { AdminErrorState } from "../components/AdminErrorState";
import { useAdminPermission } from "../hooks/useAdminPermission";
import { getErrorMessage } from "../utils/formatters";
import { customToast as toast } from "../../components/toast";

export const AdminAnalyticsPage: React.FC = () => {
  const { hasPermission } = useAdminPermission();

  const [days, setDays] = useState("14");
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAnalytics(Number(days));
      setData(res);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load analytics."));
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await adminApi.exportAnalyticsCsv(Number(days));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chatty-analytics-${days}d.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Analytics CSV exported (audit logged)");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  if (loading && !data) return <AdminLoadingSkeleton cards={4} rows={5} />;
  if (error && !data) return <AdminErrorState message={error} onRetry={loadAnalytics} />;
  if (!data) return null;

  const timeline = data.timeline || [];
  const distributions = data.distributions || {};

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Platform Analytics"
        description={`Real MongoDB aggregations over ${data.rangeDays}-day UTC window with interactive time-series drilldowns.`}
        actions={
          <>
            <AdminFilter
              label="Range"
              value={days}
              onChange={setDays}
              options={[
                { label: "Last 7 Days", value: "7" },
                { label: "Last 14 Days", value: "14" },
                { label: "Last 30 Days", value: "30" },
                { label: "Last 90 Days", value: "90" },
              ]}
            />
            <button
              type="button"
              onClick={loadAnalytics}
              disabled={loading}
              className="btn btn-sm btn-outline border-base-300 rounded-xl"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {hasPermission("analytics.export") && (
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={exporting}
                className="btn btn-sm btn-primary rounded-xl"
              >
                <Download className="size-3.5" />
                Export CSV
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AdminChart
          title="Registrations vs Abuse Reports"
          primaryLabel="Registrations"
          secondaryLabel="Reports"
          data={timeline.map((p: any) => ({
            label: p.date,
            value: p.registrations,
            secondaryValue: p.reports,
          }))}
        />
        <AdminChart
          title="Direct vs Group Messages"
          primaryLabel="Direct Messages"
          secondaryLabel="Group Messages"
          data={timeline.map((p: any) => ({
            label: p.date,
            value: p.directMessages,
            secondaryValue: p.groupMessages,
          }))}
        />
        <AdminChart
          title="Daily Call Volume"
          primaryLabel="1:1 Calls"
          data={timeline.map((p: any) => ({
            label: p.date,
            value: p.calls,
          }))}
        />
        <div className="admin-surface p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-bold pb-2 border-b border-base-300/60">
            Top Groups by Membership
          </h3>
          {(data.topGroups || []).length === 0 ? (
            <p className="text-xs text-base-content/55 py-8 text-center">No groups created yet.</p>
          ) : (
            <div className="divide-y divide-base-300/60 text-xs">
              {(data.topGroups || []).map((g: any) => (
                <div key={g._id} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-medium truncate">{g.name}</span>
                  <span className="tabular-nums font-semibold shrink-0">
                    {g.memberCount} members
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="admin-surface p-4 sm:p-5 space-y-2.5 text-xs">
          <h4 className="font-bold text-sm pb-2 border-b border-base-300/60">
            Message Encryption Split
          </h4>
          {(distributions.e2eeSplit || []).map((row: any, i: number) => (
            <div key={i} className="flex justify-between py-1">
              <span>{row.encrypted ? "E2EE Encrypted" : "Standard"}</span>
              <span className="font-semibold tabular-nums">{row.count}</span>
            </div>
          ))}
        </div>
        <div className="admin-surface p-4 sm:p-5 space-y-2.5 text-xs">
          <h4 className="font-bold text-sm pb-2 border-b border-base-300/60">
            Active 24h Stories
          </h4>
          {(distributions.storyEngagement24h || []).length === 0 ? (
            <p className="text-base-content/60 py-2">No active 24h stories.</p>
          ) : (
            (distributions.storyEngagement24h || []).map((s: any) => (
              <div key={s.mediaType} className="flex justify-between py-1">
                <span className="capitalize">{s.mediaType}</span>
                <span className="font-semibold tabular-nums">
                  {s.count} stories ({s.totalViews} views)
                </span>
              </div>
            ))
          )}
        </div>
        <div className="admin-surface p-4 sm:p-5 space-y-2.5 text-xs">
          <h4 className="font-bold text-sm pb-2 border-b border-base-300/60">
            In-App Notifications
          </h4>
          <div className="flex justify-between py-1">
            <span>Read</span>
            <span className="font-semibold tabular-nums">
              {distributions.notifications?.read ?? 0}
            </span>
          </div>
          <div className="flex justify-between py-1">
            <span>Unread</span>
            <span className="font-semibold tabular-nums">
              {distributions.notifications?.unread ?? 0}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
