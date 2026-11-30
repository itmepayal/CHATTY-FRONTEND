export type AiControlTab =
  | "overview"
  | "providers"
  | "features"
  | "quotas"
  | "logs"
  | "audit";

export type AiTimeRange = "24h" | "7d" | "30d" | "month";

export interface AiFeatureMetric {
  requests: number;
  errors: number;
  fallbacks: number;
  avgLatencyMs: number | null;
  lastRequestAt: string | null;
}

export interface AiFeatureGovernanceItem {
  key: string;
  label: string;
  description: string;
  provider: string;
  quotaCategory: string;
  routes: string[];
  enabled: boolean;
  effectivelyEnabled: boolean;
  dailyUserLimit: number | null;
  allowedRoles: string[];
  blockedUsersCount: number;
  disabledReason: string;
  metrics: AiFeatureMetric;
}

export interface AiProviderHealthSnapshot {
  status: "unknown" | "healthy" | "degraded" | "unconfigured" | "disabled" | "error";
  modelTested: string | null;
  latencyMs: number | null;
  errorMessage: string | null;
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
}

export interface AiQuotaLimits {
  text: number;
  images: number;
  voiceMinutes: number;
  analysis: number;
}

export interface AiQuotaStatus {
  limits: AiQuotaLimits;
  used: AiQuotaLimits;
  percentages: AiQuotaLimits;
  maxPct: number;
  tier: "healthy" | "elevated" | "warning" | "critical" | "exceeded";
  hasCustomQuota: boolean;
}

export interface AiUserRestriction {
  aiDisabled: boolean;
  blockedFeatures: string[];
  customDailyCap: number | null;
  reason: string;
}

export interface AiUserQuotaRow {
  _id?: string;
  id?: string;
  userId?: {
    _id: string;
    fullName?: string;
    username?: string;
    email?: string;
    avatar?: string;
    role?: string;
    status?: string;
  };
  month: string;
  textRequests: number;
  imageGenerations: number;
  voiceMinutes: number;
  analysisRequests: number;
  quotaLimits: AiQuotaLimits;
  quotaStatus?: AiQuotaStatus;
  restriction?: AiUserRestriction | null;
}

export interface AiRequestLogItem {
  _id: string;
  requestId: string;
  userId?: {
    _id: string;
    fullName?: string;
    username?: string;
    email?: string;
  } | null;
  feature: string;
  category: string;
  provider: string;
  model: string | null;
  status: "success" | "fallback" | "error" | "blocked" | "rate_limited";
  failureCategory: string | null;
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  httpStatus: number | null;
  errorMessage: string | null;
  createdAt: string;
}

export const AI_RANGE_OPTIONS: { value: AiTimeRange; label: string }[] = [
  { value: "24h", label: "Last 24 Hours" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "month", label: "Selected Month" },
];

export const FAILURE_CATEGORY_LABELS: Record<string, string> = {
  unconfigured: "Missing API Key",
  quota_exceeded: "Provider Quota Exceeded (429)",
  rate_limited: "Rate Limited",
  timeout: "Request Timeout",
  auth_error: "Authentication / Key Rejected",
  model_error: "Invalid / Unsupported Model",
  network_error: "Network / Upstream Unreachable",
  feature_disabled: "Disabled by Feature Policy",
  provider_disabled: "Provider Paused by Admin",
  user_quota_exceeded: "User Quota Reached",
  user_blocked: "User Restricted",
  bad_gateway: "Provider Upstream Error (5xx)",
  unknown: "Unclassified Failure",
};

export const QUOTA_TIER_BADGE: Record<
  string,
  { label: string; badgeClass: string }
> = {
  healthy: {
    label: "Normal",
    badgeClass: "bg-success/12 text-success border-success/25",
  },
  elevated: {
    label: "50%+ Used",
    badgeClass: "bg-info/12 text-info border-info/25",
  },
  warning: {
    label: "75%+ Warning",
    badgeClass: "bg-warning/15 text-warning border-warning/30",
  },
  critical: {
    label: "90%+ Critical",
    badgeClass: "bg-error/12 text-error border-error/25",
  },
  exceeded: {
    label: "100% Exceeded",
    badgeClass: "bg-error/20 text-error border-error/40",
  },
};
