import React from "react";
import { BarChart2, RefreshCw, Zap } from "lucide-react";
import { IconButton } from "../chat-ui";
import { useAiUsage } from "../../hooks/useAiUsage.js";

const format = (number) => Number(number || 0).toLocaleString();
const tone = (percent) => percent >= 100 ? "bg-error" : percent >= 80 ? "bg-warning" : "bg-primary";

export const AIUsageCard = ({ compact = false, className = "" }) => {
  const { usage, isLoading, error, refresh } = useAiUsage();
  const percent = Math.min(100, Number(usage?.percent || 0));
  const reset = usage?.resetsAt ? new Date(usage.resetsAt).toLocaleDateString() : "—";
  const bar = <div className="h-2 w-full overflow-hidden rounded-full bg-base-300/70" role="progressbar" aria-label="Monthly AI token usage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><div className={`${tone(percent)} h-full rounded-full transition-all`} style={{ width: `${percent}%` }} /></div>;

  if (compact) return (
    <div className={`rounded-xl border border-base-300/80 bg-base-100 px-3.5 py-2.5 shadow-2xs ${className}`}>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-1.5 font-semibold text-base-content"><Zap className="size-3.5 text-primary" />Monthly Quota</span>
        <span className="tabular-nums text-base-content/70">{usage ? `${format(usage.used)} / ${format(usage.limit)} tokens` : isLoading ? "Loading…" : "Unavailable"}</span>
      </div>
      {bar}
      {error && <div role="alert" className="mt-1 flex items-center justify-between gap-2 text-[11px] text-error"><span>{error}</span><button type="button" className="shrink-0 underline" onClick={refresh}>Retry</button></div>}
    </div>
  );

  const features = Object.entries(usage?.byFeature || {}).filter(([name]) => name !== "memory");
  const maxDaily = Math.max(1, ...(usage?.daily || []).map((day) => day.tokens));
  return (
    <section className={`rounded-2xl border border-base-300/80 bg-base-100 p-4 shadow-2xs sm:p-5 ${className}`} aria-label="Monthly AI token usage">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5"><span className="flex size-8 items-center justify-center rounded-xl bg-primary/12 text-primary"><BarChart2 className="size-4" /></span><div><h3 className="text-sm font-bold text-base-content">Monthly Quota & Usage</h3><p className="text-xs text-base-content/60">Calendar month in Asia/Kolkata · resets {reset}</p></div></div>
        <IconButton icon={RefreshCw} label="Refresh usage data" size="xs" loading={isLoading} onClick={refresh} />
      </div>
      {error && <div role="alert" className="mb-3 flex items-center justify-between rounded-lg bg-error/10 p-3 text-xs text-error">{error}<button className="underline" onClick={refresh}>Retry</button></div>}
      {isLoading && !usage ? <div className="space-y-3 animate-pulse"><div className="h-4 w-2/3 rounded bg-base-300" />{bar}<div className="h-24 rounded bg-base-200" /></div> : usage ? <>
        <div className="mb-4 rounded-xl border border-base-200 bg-base-200/40 p-3">
          <div className="mb-2 flex justify-between text-xs"><span className="font-semibold">{format(usage.used)} / {format(usage.limit)} tokens</span><span>{percent}%</span></div>{bar}
          {usage.remaining <= 0 && <p className="mt-2 text-xs font-semibold text-error">Limit reached · resets {reset}</p>}
          <p className="mt-2 text-[11px] text-base-content/55">{format(usage.remaining)} tokens remaining</p>
        </div>
        {!usage.used && <p className="mb-4 rounded-lg border border-dashed border-base-300 p-4 text-center text-xs text-base-content/60">No AI usage recorded this month.</p>}
        <h4 className="mb-2 text-xs font-bold">Usage by feature</h4>
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">{features.map(([feature, tokens]) => <div key={feature} className="rounded-lg bg-base-200/50 p-2"><div className="text-[11px] capitalize text-base-content/60">{feature}</div><div className="text-sm font-semibold tabular-nums">{format(tokens)}</div></div>)}</div>
        <h4 className="mb-2 text-xs font-bold">Daily usage</h4>
        {usage.daily?.length ? <div className="mb-4 flex h-28 items-end gap-1 overflow-x-auto rounded-lg bg-base-200/30 p-2" aria-label="Daily token usage chart">{usage.daily.map((day) => <div key={day.date} className="flex h-full min-w-5 flex-col items-center justify-end gap-1" title={`${day.date}: ${format(day.tokens)} tokens`}><div className="w-3 rounded-t bg-primary/80" style={{ height: `${Math.max(4, day.tokens / maxDaily * 78)}%` }} /><span className="text-[8px] text-base-content/45">{day.date.slice(-2)}</span></div>)}</div> : <p className="mb-4 text-xs text-base-content/50">No daily activity yet.</p>}
        <h4 className="mb-2 text-xs font-bold">Recent requests</h4>
        {usage.recent?.length ? <ul className="max-h-40 space-y-1 overflow-auto">{usage.recent.map((item, index) => <li key={`${item.createdAt}-${index}`} className="flex justify-between rounded-md bg-base-200/30 px-2 py-1.5 text-[11px]"><span className="capitalize">{item.feature}</span><span className="tabular-nums">{format(item.tokens)} · {new Date(item.createdAt).toLocaleString()}</span></li>)}</ul> : <p className="text-xs text-base-content/50">No recent requests.</p>}
      </> : !error && <p className="text-xs text-base-content/60">Usage is not available yet.</p>}
    </section>
  );
};

export default AIUsageCard;
