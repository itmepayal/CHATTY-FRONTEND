export const formatNumber = (val: number | null | undefined): string => {
  if (val === null || val === undefined || Number.isNaN(val)) return "Unavailable";
  return new Intl.NumberFormat("en-US").format(val);
};

export const formatDateTime = (iso?: string | null): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const formatRelativeTime = (iso?: string | null): string => {
  if (!iso) return "Never";
  const diffSec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (Number.isNaN(diffSec)) return "—";
  if (diffSec < 60) return `${Math.max(0, diffSec)}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
};

export const formatDurationSec = (sec?: number | null): string => {
  if (sec === null || sec === undefined) return "—";
  const s = Math.max(0, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
};

export const getErrorMessage = (err: any, fallback = "Operation failed"): string =>
  err?.response?.data?.message || err?.message || fallback;
