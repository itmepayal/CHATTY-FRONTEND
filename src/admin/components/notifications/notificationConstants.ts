export type NotificationControlTab =
  | "overview"
  | "compose"
  | "history"
  | "scheduled"
  | "deliveries"
  | "policy";

export type BroadcastTypeValue =
  | "system_announcement"
  | "system_maintenance"
  | "system_alert"
  | "security_alert"
  | "feature_announcement"
  | "platform_update";

export type BroadcastPriorityValue = "low" | "normal" | "high" | "critical";

export type BroadcastScopeValue =
  | "all_active"
  | "all_registered"
  | "online_users"
  | "offline_users"
  | "admins_only"
  | "specific_users"
  | "specific_groups";

export const BROADCAST_TYPE_OPTIONS: {
  value: BroadcastTypeValue;
  label: string;
  desc: string;
}[] = [
  {
    value: "system_announcement",
    label: "System Announcement",
    desc: "General platform notice for users",
  },
  {
    value: "system_maintenance",
    label: "Scheduled Maintenance",
    desc: "Service window & downtime notice",
  },
  {
    value: "system_alert",
    label: "System Alert",
    desc: "Important operational advisory",
  },
  {
    value: "security_alert",
    label: "Security Alert",
    desc: "Bypasses Quiet Hours/DND when safety-critical",
  },
  {
    value: "feature_announcement",
    label: "Feature Announcement",
    desc: "Product release & capability update",
  },
  {
    value: "platform_update",
    label: "Platform Update",
    desc: "Version & policy update notice",
  },
];

export const BROADCAST_PRIORITY_OPTIONS: {
  value: BroadcastPriorityValue;
  label: string;
}[] = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "critical", label: "Critical (Urgent)" },
];

export const AUDIENCE_SCOPE_OPTIONS: {
  value: BroadcastScopeValue;
  label: string;
  desc: string;
}[] = [
  {
    value: "all_active",
    label: "All Active Users",
    desc: "Active accounts up to configured batch limit",
  },
  {
    value: "all_registered",
    label: "All Registered Accounts",
    desc: "Every registered user up to batch limit",
  },
  {
    value: "online_users",
    label: "Currently Online Users",
    desc: "Users currently connected over Socket.IO",
  },
  {
    value: "offline_users",
    label: "Currently Offline Users",
    desc: "Active users not currently connected",
  },
  {
    value: "admins_only",
    label: "Administrators Only",
    desc: "All active RBAC & legacy admin accounts",
  },
  {
    value: "specific_users",
    label: "Selected Users",
    desc: "Search & pick individual target accounts",
  },
  {
    value: "specific_groups",
    label: "Selected Groups",
    desc: "Unique active members across selected groups",
  },
];

export const BROADCAST_STATUS_LABELS: Record<string, string> = {
  queued: "Queued",
  scheduled: "Scheduled",
  processing: "Processing",
  completed: "Completed",
  partial_failure: "Partial Failure",
  failed: "Failed",
  cancelled: "Cancelled",
};
