export type AccountStatus = "active" | "suspended" | "banned" | "deactivated";

export type AdminRole =
  | "super_admin"
  | "admin"
  | "user_admin"
  | "moderator"
  | "support_admin"
  | "ai_ops_admin"
  | "security_admin"
  | "analytics_viewer";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminUserProfile {
  id: string;
  _id?: string;
  fullName: string;
  email: string;
  username?: string | null;
  avatar?: { url?: string; public_id?: string } | string | null;
  role: "user" | "admin";
  adminRole: AdminRole | null;
  adminRoles?: AdminRole[];
  permissions: string[];
  status: AccountStatus;
  twoFactorEnabled: boolean;
  lastLoginAt?: string | null;
}

export interface AdminInvitationItem {
  id: string;
  _id?: string;
  email: string;
  roles: AdminRole[];
  permissions: string[];
  status: "pending" | "pending_delivery" | "accepted" | "revoked" | "expired" | "delivery_failed";
  deliveryStatus: "sent" | "pending_delivery" | "failed" | "pending";
  deliveryErrorCode?: string | null;
  deliveryError?: string | null;
  deliveryAttempts?: number;
  expiresAt: string;
  createdAt: string;
  invitedBy?: { _id?: string; fullName?: string; email?: string } | null;
}

export interface AdminLoginResponse {
  mfaEnrollmentRequired?: boolean;
  enrollmentToken?: string;
  qrCodeDataUrl?: string;
  secret?: string;
  twoFactorRequired?: boolean;
  challengeToken?: string;
  admin?: AdminUserProfile;
  token?: {
    accessToken: string;
    refreshToken: string;
  };
}

export interface DashboardDailyActivityPoint {
  date: string;
  newUsers: number;
  directMessages: number;
  groupMessages: number;
  totalMessages: number;
  audioCalls?: number;
  videoCalls?: number;
  groupCalls?: number;
  aiSuccessful?: number;
  aiFailed?: number;
}

export interface DashboardOverview {
  visibleSections?: Record<string, boolean>;
  platformHealth?: {
    api: string;
    mongodb: string;
    redis: string;
    socketIo: string;
    activeSocketConnections: number;
    onlineUsersCount: number;
    uptimeSec: number;
    heapUsagePct: number;
    cpuUtilizationPct: number;
  };
  kpis: {
    totalUsers: number | null;
    activeUsers: number | null;
    activeAdminsCount?: number | null;
    pendingInvitationsCount?: number | null;
    suspendedUsers: number | null;
    bannedUsers: number | null;
    deactivatedUsers: number | null;
    onlineUsers: number | null;
    newRegistrations24h: number | null;
    newRegistrations7d: number | null;
    dau: number | null;
    mau: number | null;
    totalMessages: number | null;
    totalDirectMessages: number | null;
    totalGroupMessages: number | null;
    messages24h: number | null;
    e2eeMessagesCount: number | null;
    e2eeAdoptionRate: number | null;
    totalGroups: number | null;
    activeGroups: number | null;
    suspendedGroups: number | null;
    restrictedGroups?: number | null;
    archivedGroups?: number | null;
    activeCalls: number | null;
    activeDirectCalls: number | null;
    activeGroupCalls: number | null;
    calls24h: number | null;
    pendingReports: number | null;
    pendingAiReports: number | null;
    activeSessions: number | null;
    revokedSessions?: number | null;
    expiredSessions?: number | null;
    activeStories: number | null;
    aiRequestsMonth: number | null;
    aiSuccessfulRequestsMonth?: number | null;
    aiFailedRequestsMonth?: number | null;
    aiTotalTokensMonth?: number | null;
    aiActiveUsersMonth: number | null;
    aiGeminiConfigured: boolean | null;
    communitiesCount: number | null;
    aiEstimatedCostUsd: number | null;
    webRtcPacketLossPercent: number | null;
    webRtcAvgRttMs?: number | null;
    webRtcAvgJitterMs?: number | null;
    webRtcLastTelemetryAt?: string | null;
    webRtcTelemetryStale?: boolean;
    webPushDeliveryRatePercent: number | null;
  };
  charts: {
    dailyActivity7d: DashboardDailyActivityPoint[];
    userStatusDistribution?: Array<{ key: string; label: string; count: number }>;
    sessionDistribution?: Array<{ key: string; label: string; count: number }>;
    moderationStatusBreakdown?: Array<{ status: string; count: number }>;
  };
  recentAuditLogs: AdminAuditLogEntry[];
  recentReports: ModerationReportItem[];
  recentSecurityEvents: SecurityEventItem[];
  dataAvailability: {
    communitiesSupported: boolean;
    aiTokensTracked?: boolean;
    aiTokenCostsTracked: boolean;
    webRtcMediaQualityTracked: boolean;
    webPushDeliveryTracked: boolean;
    storiesTtlHours: number;
  };
  generatedAt: string;
}

export interface AdminUserItem {
  id: string;
  _id: string;
  fullName: string;
  email: string;
  username?: string;
  avatar?: { url?: string } | null;
  bio?: string;
  role: "user" | "admin";
  adminRole?: AdminRole | null;
  effectiveAdminRole?: AdminRole | null;
  status: AccountStatus;
  statusReason?: string | null;
  statusUpdatedAt?: string | null;
  twoFactorEnabled: boolean;
  isOnline?: boolean;
  e2eeKeyConfigured?: boolean;
  lastSeen?: string | null;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface AdminSessionItem {
  id: string;
  _id: string;
  userId: {
    _id: string;
    fullName: string;
    email: string;
    username?: string;
    status: AccountStatus;
  } | string;
  device?: {
    label?: string;
    browser?: string;
    os?: string;
    type?: string;
  };
  ip?: string;
  location?: string;
  revoked: boolean;
  isExpired?: boolean;
  lastActivity: string;
  expiresAt: string;
  createdAt: string;
}

export interface AdminGroupItem {
  id: string;
  _id: string;
  name: string;
  avatar?: { url?: string } | null;
  owner?: { _id: string; fullName: string; email: string; username?: string } | null;
  memberCount: number;
  messageCount: number;
  status: "active" | "suspended";
  suspendedReason?: string | null;
  suspendedAt?: string | null;
  keyVersion?: number;
  lastMessageAt?: string | null;
  createdAt: string;
}

export interface ModerationReportItem {
  id: string;
  _id: string;
  reporterId?: { _id: string; fullName: string; email: string; username?: string } | null;
  reportedUserId?: { _id: string; fullName: string; email: string; username?: string; status?: AccountStatus } | null;
  messageId?: string | null;
  reason: string;
  details?: string;
  status: "pending" | "under_review" | "reviewed" | "dismissed" | "action_taken";
  assignedTo?: { _id: string; fullName: string; email: string } | null;
  resolvedBy?: { _id: string; fullName: string; email: string } | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
  actionTaken?: string | null;
  escalated?: boolean;
  escalatedAt?: string | null;
  escalationReason?: string | null;
  reopenedCount?: number;
  createdAt: string;
}

export interface AdminAuditLogEntry {
  id?: string;
  _id: string;
  actorId: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  reason?: string | null;
  description?: string | null;
  metadata?: Record<string, unknown>;
  previousState?: Record<string, unknown> | null;
  newState?: Record<string, unknown> | null;
  failureCode?: string | null;
  ip?: string | null;
  userAgentSummary?: string | null;
  status: "success" | "failure" | "denied";
  createdAt: string;
}

export interface SecurityEventItem {
  id?: string;
  _id: string;
  type: string;
  label?: string;
  category?: string;
  description?: string;
  severity: "info" | "low" | "medium" | "high" | "critical";
  actorType?: "admin" | "user" | "anonymous" | "system";
  userId?: string | null;
  email?: string | null;
  ip?: string | null;
  userAgentSummary?: string | null;
  path?: string | null;
  method?: string | null;
  targetId?: string | null;
  targetType?: string | null;
  count?: number;
  firstSeen?: string;
  lastSeen?: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface SecuritySummaryResponse {
  period: "24h" | "7d";
  generatedAt: string;
  securityEvents: number;
  highCriticalEvents: number;
  adminTwoFactor: {
    totalActiveAdmins: number;
    enrolledCount: number;
    without2faCount: number;
    pendingInvitationsCount: number;
  };
  revokedSessions: number;
  requireAdmin2FA: boolean;
  severityBreakdown: Record<string, number>;
  categoryBreakdown: Record<string, number>;
}

export interface RealtimeAdminFeedEvent {
  id: string;
  event: string;
  payload: Record<string, unknown>;
  receivedAt: string;
}
