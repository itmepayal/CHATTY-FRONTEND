import { axiosInstance } from "../../lib/axios.js";
import type {
  AdminLoginResponse,
  AdminUserProfile,
  DashboardOverview,
} from "../types/admin.types";

const ADMIN_TOKEN_KEY = "chatty-admin-token";

export const getStoredAdminToken = (): string | null => {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setStoredAdminToken = (token: string | null) => {
  try {
    if (token) {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {}
};

const authHeaders = () => {
  const token = getStoredAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const unwrap = <T>(res: { data: { data?: T } & T }): T => {
  if (
    res?.data &&
    typeof res.data === "object" &&
    "data" in res.data &&
    res.data.data !== undefined
  ) {
    return res.data.data as T;
  }
  return res.data as T;
};

export const adminApi = {
  async login(payload: {
    email: string;
    password: string;
  }): Promise<AdminLoginResponse> {
    const res = await axiosInstance.post("/admin/auth/login", payload, {
      withCredentials: true,
    });
    const data = unwrap<AdminLoginResponse>(res);
    if (data?.token?.accessToken) {
      setStoredAdminToken(data.token.accessToken);
    }
    return data;
  },

  async verify2FA(payload: {
    challengeToken: string;
    code: string;
    useRecoveryCode?: boolean;
  }): Promise<AdminLoginResponse> {
    const res = await axiosInstance.post("/admin/auth/verify-2fa", payload, {
      withCredentials: true,
    });
    const data = unwrap<AdminLoginResponse>(res);
    if (data?.token?.accessToken) {
      setStoredAdminToken(data.token.accessToken);
    }
    return data;
  },

  async enrollMfa(payload: {
    enrollmentToken: string;
    code: string;
  }): Promise<AdminLoginResponse> {
    const res = await axiosInstance.post("/admin/auth/enroll-mfa", payload, {
      withCredentials: true,
    });
    const data = unwrap<AdminLoginResponse>(res);
    if (data?.token?.accessToken) {
      setStoredAdminToken(data.token.accessToken);
    }
    return data;
  },

  async acceptAdminInvitation(token: string) {
    const res = await axiosInstance.post(
      "/admin/admin-invitations/accept",
      { token },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async refresh(): Promise<AdminLoginResponse> {
    const res = await axiosInstance.post(
      "/admin/auth/refresh",
      {},
      { withCredentials: true, headers: authHeaders() },
    );
    const data = unwrap<AdminLoginResponse>(res);
    if (data?.token?.accessToken) {
      setStoredAdminToken(data.token.accessToken);
    }
    return data;
  },

  async me(): Promise<{ admin: AdminUserProfile }> {
    const res = await axiosInstance.get("/admin/auth/me", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<{ admin: AdminUserProfile }>(res);
  },

  async logout(): Promise<void> {
    try {
      await axiosInstance.post(
        "/admin/auth/logout",
        {},
        { withCredentials: true, headers: authHeaders() },
      );
    } finally {
      setStoredAdminToken(null);
    }
  },

  async getDashboard(): Promise<DashboardOverview> {
    const res = await axiosInstance.get("/admin/dashboard", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<DashboardOverview>(res);
  },

  async getAnalytics(days = 14) {
    const res = await axiosInstance.get("/admin/analytics", {
      params: { days },
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async exportAnalyticsCsv(days = 14): Promise<Blob> {
    const res = await axiosInstance.get("/admin/analytics/export", {
      params: { days },
      responseType: "blob",
      withCredentials: true,
      headers: authHeaders(),
    });
    return res.data as Blob;
  },

  async listUsers(params: Record<string, string | number | undefined>) {
    const res = await axiosInstance.get("/admin/users", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getUserDetails(userId: string) {
    const res = await axiosInstance.get(`/admin/users/${userId}`, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async updateUser(userId: string, body: Record<string, unknown>) {
    const res = await axiosInstance.patch(`/admin/users/${userId}`, body, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async suspendUser(userId: string, reason: string, terminateSessions = true) {
    const res = await axiosInstance.post(
      `/admin/users/${userId}/suspend`,
      { reason, terminateSessions },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async reactivateUser(userId: string, reason?: string) {
    const res = await axiosInstance.post(
      `/admin/users/${userId}/reactivate`,
      { reason },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async banUser(userId: string, reason: string) {
    const res = await axiosInstance.post(
      `/admin/users/${userId}/ban`,
      { reason },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async deactivateUser(userId: string, reason: string) {
    const res = await axiosInstance.post(
      `/admin/users/${userId}/deactivate`,
      { reason },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async deleteUser(userId: string, reason: string) {
    const res = await axiosInstance.delete(`/admin/users/${userId}`, {
      data: { reason },
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getUserSessions(userId: string) {
    const res = await axiosInstance.get(`/admin/users/${userId}/sessions`, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async listSessions(params: Record<string, string | number | undefined>) {
    const res = await axiosInstance.get("/admin/sessions", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async revokeSession(sessionId: string, reason?: string) {
    const res = await axiosInstance.post(
      `/admin/sessions/${sessionId}/revoke`,
      { reason },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async revokeAllUserSessions(userId: string, reason?: string) {
    const res = await axiosInstance.post(
      `/admin/users/${userId}/sessions/revoke-all`,
      { reason },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  // Groups
  async listGroups(params: Record<string, string | number | undefined>) {
    const res = await axiosInstance.get("/admin/groups", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getGroupDetails(groupId: string) {
    const res = await axiosInstance.get(`/admin/groups/${groupId}`, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async suspendGroup(groupId: string, reason: string) {
    const res = await axiosInstance.post(
      `/admin/groups/${groupId}/suspend`,
      { reason },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async reactivateGroup(groupId: string) {
    const res = await axiosInstance.post(
      `/admin/groups/${groupId}/reactivate`,
      {},
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async deleteGroup(groupId: string, reason?: string) {
    const res = await axiosInstance.delete(`/admin/groups/${groupId}`, {
      data: { reason },
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  // Moderation
  async listReports(params: Record<string, string | number | undefined>) {
    const res = await axiosInstance.get("/admin/moderation/reports", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getReportDetails(reportId: string) {
    const res = await axiosInstance.get(
      `/admin/moderation/reports/${reportId}`,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async assignReport(reportId: string, assignedTo?: string | null) {
    const res = await axiosInstance.post(
      `/admin/moderation/reports/${reportId}/assign`,
      { assignedTo },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async resolveReport(
    reportId: string,
    payload: { status: string; resolutionNote?: string; actionTaken?: string },
  ) {
    const res = await axiosInstance.patch(
      `/admin/moderation/reports/${reportId}`,
      payload,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async listAiModerationReports(
    params: Record<string, string | number | undefined>,
  ) {
    const res = await axiosInstance.get("/admin/moderation/ai-reports", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async updateAiModerationReport(
    reportId: string,
    payload: { status: string; note?: string },
  ) {
    const res = await axiosInstance.patch(
      `/admin/moderation/ai-reports/${reportId}`,
      payload,
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  // Calls
  async getCallsOverview(params: Record<string, string | number | undefined>) {
    const res = await axiosInstance.get("/admin/calls", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async terminateCall(
    callId: string,
    kind: "direct" | "group",
    reason?: string,
  ) {
    const res = await axiosInstance.post(
      `/admin/calls/${callId}/terminate`,
      { kind, reason },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  // AI
  async getAiOverview(params: Record<string, string | number | undefined>) {
    const res = await axiosInstance.get("/admin/ai", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async updateAiUserQuota(userId: string, payload: Record<string, unknown>) {
    const res = await axiosInstance.patch(
      `/admin/ai/quotas/${userId}`,
      payload,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async toggleAiFeature(aiAssistantEnabled: boolean, reason?: string) {
    const res = await axiosInstance.patch(
      "/admin/ai/feature-availability",
      { aiAssistantEnabled, reason },
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  // Stories
  async listStories(params: Record<string, string | number | undefined>) {
    const res = await axiosInstance.get("/admin/stories", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async deleteStory(storyId: string, reason?: string) {
    const res = await axiosInstance.delete(`/admin/stories/${storyId}`, {
      data: { reason },
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  // Notifications
  async getNotificationsOverview(
    params: Record<string, string | number | undefined>,
  ) {
    const res = await axiosInstance.get("/admin/notifications", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async broadcastNotification(payload: {
    title: string;
    body: string;
    type: "system_announcement" | "system_maintenance";
    priority: "normal" | "high" | "critical";
    targetScope: "all_active" | "admins_only" | "specific_users";
    userIds?: string[];
  }) {
    const res = await axiosInstance.post(
      "/admin/notifications/broadcast",
      payload,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  // Gifts (reuses existing /gifts/admin endpoints)
  async getGiftsCatalog(
    params?: Record<string, string | number | boolean | undefined>,
  ) {
    const res = await axiosInstance.get("/gifts", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getGiftCategories() {
    const res = await axiosInstance.get("/gifts/categories", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any> | any[]>(res);
  },

  async createGift(payload: Record<string, unknown>) {
    const res = await axiosInstance.post("/gifts/admin", payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async updateGift(id: string, payload: Record<string, unknown>) {
    const res = await axiosInstance.patch(`/gifts/admin/${id}`, payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async deleteGift(id: string) {
    const res = await axiosInstance.delete(`/gifts/admin/${id}`, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async creditWalletCoins(payload: {
    userId: string;
    amount: number;
    reason?: string;
  }) {
    const res = await axiosInstance.post(
      "/gifts/admin/wallet/credit",
      payload,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  // Badges (reuses existing /badges/admin endpoints)
  async getBadgesCatalog() {
    const res = await axiosInstance.get("/badges/catalog", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getBadgeAuditLogs() {
    const res = await axiosInstance.get("/badges/admin/audit-logs", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async createBadge(payload: Record<string, unknown>) {
    const res = await axiosInstance.post("/badges/admin/create", payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async awardBadge(payload: {
    userId: string;
    badgeId?: string;
    badgeSlug?: string;
    reason?: string;
  }) {
    const res = await axiosInstance.post("/badges/admin/award", payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async revokeBadge(payload: {
    userId: string;
    badgeId?: string;
    badgeSlug?: string;
    reason?: string;
  }) {
    const res = await axiosInstance.post("/badges/admin/revoke", payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  // Stickers (reuses existing /stickers/admin endpoints)
  async getStickerMarketplace(
    params?: Record<string, string | number | boolean | undefined>,
    signal?: AbortSignal,
  ) {
    const res = await axiosInstance.get("/stickers/packs", {
      params,
      withCredentials: true,
      headers: authHeaders(),
      signal,
    });
    return unwrap<Record<string, any>>(res);
  },

  async getStickerPackDetails(packId: string) {
    const res = await axiosInstance.get(`/stickers/packs/${packId}`, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getStickerAnalytics() {
    const res = await axiosInstance.get("/stickers/admin/analytics", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getStickerPendingPacks() {
    const res = await axiosInstance.get("/stickers/admin/pending", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getStickerIntegrity() {
    const res = await axiosInstance.get("/stickers/admin/integrity", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async scanStickerIntegrity() {
    const res = await axiosInstance.post(
      "/stickers/admin/integrity/scan",
      {},
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async getStickerCategories() {
    const res = await axiosInstance.get("/stickers/admin/categories", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async createStickerCategory(payload: {
    name: string;
    slug?: string;
    description?: string;
    icon?: string;
    displayOrder?: number;
    isActive?: boolean;
  }) {
    const res = await axiosInstance.post(
      "/stickers/admin/categories",
      payload,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async updateStickerCategory(
    categoryId: string,
    payload: {
      name?: string;
      slug?: string;
      description?: string;
      icon?: string;
      displayOrder?: number;
      isActive?: boolean;
    },
  ) {
    const res = await axiosInstance.patch(
      `/stickers/admin/categories/${categoryId}`,
      payload,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async deleteStickerCategory(categoryId: string, reassignTo?: string) {
    const res = await axiosInstance.delete(
      `/stickers/admin/categories/${categoryId}`,
      {
        params: reassignTo ? { reassignTo } : undefined,
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async updateStickerPackStatus(
    packId: string,
    payload: { status: string; rejectionReason?: string },
  ) {
    const res = await axiosInstance.post(
      `/stickers/admin/packs/${packId}/status`,
      payload,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async updateStickerPack(
    packId: string,
    payload: Record<string, unknown>,
  ) {
    const res = await axiosInstance.patch(
      `/stickers/admin/packs/${packId}`,
      payload,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async deleteStickerPack(packId: string) {
    const res = await axiosInstance.delete(
      `/stickers/admin/packs/${packId}`,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async getDisabledStickerPacks(
    params?: Record<string, string | number | undefined>,
    signal?: AbortSignal,
  ) {
    const res = await axiosInstance.get("/stickers/admin/disabled-packs", {
      params,
      withCredentials: true,
      headers: authHeaders(),
      signal,
    });
    return unwrap<Record<string, any>>(res);
  },

  async disableStickerPack(
    packId: string,
    payload: { reason: string; notes?: string },
  ) {
    const res = await axiosInstance.post(
      `/stickers/admin/packs/${packId}/disable`,
      payload,
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async restoreStickerPack(
    packId: string,
    payload?: { notes?: string },
  ) {
    const res = await axiosInstance.post(
      `/stickers/admin/packs/${packId}/restore`,
      payload || {},
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async bulkRestoreStickerPacks(packIds: string[], notes?: string) {
    const res = await axiosInstance.post(
      "/stickers/admin/packs/bulk-restore",
      { packIds, notes },
      {
        withCredentials: true,
        headers: authHeaders(),
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  // Audit, Security, System Health, Roles, Settings
  async listAuditLogs(
    params: Record<string, string | number | undefined>,
    signal?: AbortSignal,
  ) {
    const res = await axiosInstance.get("/admin/audit-logs", {
      params,
      withCredentials: true,
      headers: authHeaders(),
      signal,
    });
    return unwrap<Record<string, any>>(res);
  },

  async exportAuditLogs(
    params: Record<string, string | number | boolean | undefined>,
  ): Promise<Blob> {
    const res = await axiosInstance.get("/admin/audit-logs/export", {
      params,
      withCredentials: true,
      headers: authHeaders(),
      responseType: "blob",
    });
    return res.data as Blob;
  },

  async getSecurityOverview(
    params: Record<string, string | number | undefined>,
    signal?: AbortSignal,
  ) {
    const res = await axiosInstance.get("/admin/security", {
      params,
      withCredentials: true,
      headers: authHeaders(),
      signal,
    });
    return unwrap<Record<string, any>>(res);
  },

  async getSecuritySummary(
    period: "24h" | "7d" = "24h",
    signal?: AbortSignal,
  ) {
    const res = await axiosInstance.get("/admin/security/summary", {
      params: { period },
      withCredentials: true,
      headers: authHeaders(),
      signal,
    });
    return unwrap<Record<string, any>>(res);
  },

  async getSecurityEvents(
    params: Record<string, string | number | undefined>,
    signal?: AbortSignal,
  ) {
    const res = await axiosInstance.get("/admin/security/events", {
      params,
      withCredentials: true,
      headers: authHeaders(),
      signal,
    });
    return unwrap<Record<string, any>>(res);
  },

  async exportSecurityEvents(
    params: Record<string, string | number | boolean | undefined>,
  ): Promise<Blob> {
    const res = await axiosInstance.get("/admin/security/export", {
      params,
      withCredentials: true,
      headers: authHeaders(),
      responseType: "blob",
    });
    return res.data as Blob;
  },

  async getSystemHealth(signal?: AbortSignal) {
    const res = await axiosInstance.get("/admin/system/health", {
      withCredentials: true,
      headers: authHeaders(),
      signal,
    });
    return unwrap<Record<string, any>>(res);
  },

  async probeSystemHealth(signal?: AbortSignal) {
    const res = await axiosInstance.post(
      "/admin/system/health/probe",
      {},
      {
        withCredentials: true,
        headers: authHeaders(),
        signal,
      },
    );
    return unwrap<Record<string, any>>(res);
  },

  async getSystemHealthHistory(signal?: AbortSignal) {
    const res = await axiosInstance.get("/admin/system/health/history", {
      withCredentials: true,
      headers: authHeaders(),
      signal,
    });
    return unwrap<Record<string, any>>(res);
  },

  async getSystemHealthIncidents(signal?: AbortSignal) {
    const res = await axiosInstance.get("/admin/system/health/incidents", {
      withCredentials: true,
      headers: authHeaders(),
      signal,
    });
    return unwrap<Record<string, any>>(res);
  },

  async getRolesMatrix() {
    const res = await axiosInstance.get("/admin/rbac/matrix", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async simulateRbacPolicy(payload: {
    roles: string[];
    permission?: string | null;
    explicitDenies?: string[];
    explicitGrants?: string[];
  }) {
    const res = await axiosInstance.post("/admin/rbac/simulate", payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async reverifyMfa(code: string, useRecoveryCode = false) {
    const res = await axiosInstance.post(
      "/admin/auth/reverify-mfa",
      { code, useRecoveryCode },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  // Enterprise Admin Governance & Invitations
  async listAdmins(params: Record<string, string | number | undefined>) {
    const res = await axiosInstance.get("/admin/admins", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getAdminDetails(adminId: string) {
    const res = await axiosInstance.get(`/admin/admins/${adminId}`, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async listAdminInvitations(params: Record<string, string | number | undefined>) {
    const res = await axiosInstance.get("/admin/admins/invitations", {
      params,
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async createAdminInvitation(payload: {
    email: string;
    roles: string[];
    permissions?: string[];
  }) {
    const res = await axiosInstance.post("/admin/admins/invitations", payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async resendAdminInvitation(invitationId: string) {
    const res = await axiosInstance.post(
      "/admin/admin-invitations/resend",
      { invitationId },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async cancelAdminInvitation(invitationId: string) {
    const res = await axiosInstance.delete(`/admin/admin-invitations/${invitationId}`, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async copyAdminInviteLink(invitationId: string) {
    const res = await axiosInstance.post(
      `/admin/admin-invitations/${invitationId}/copy-link`,
      {},
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async getEmailHealth() {
    const res = await axiosInstance.get("/admin/email/health", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async updateAdminRoles(
    adminId: string,
    payload: { adminRoles: string[]; reason?: string },
  ) {
    const res = await axiosInstance.patch(`/admin/admins/${adminId}/roles`, payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async updateAdminPermissions(
    adminId: string,
    payload: {
      adminPermissions: string[];
      adminPermissionDenials: string[];
      reason?: string;
    },
  ) {
    const res = await axiosInstance.patch(
      `/admin/admins/${adminId}/permissions`,
      payload,
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async updateAdminStatus(
    adminId: string,
    payload: { status: "active" | "suspended" | "deactivated"; reason?: string },
  ) {
    const res = await axiosInstance.patch(`/admin/admins/${adminId}/status`, payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async revokeAdminSessions(adminId: string, reason?: string) {
    const res = await axiosInstance.post(
      `/admin/admins/${adminId}/revoke-sessions`,
      { reason },
      { withCredentials: true, headers: authHeaders() },
    );
    return unwrap<Record<string, any>>(res);
  },

  async assignAdminRole(
    userId: string,
    payload: {
      adminRole: string | null;
      adminPermissions?: string[];
      reason?: string;
    },
  ) {
    const res = await axiosInstance.patch(`/admin/roles/${userId}`, payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getSettings() {
    const res = await axiosInstance.get("/admin/settings", {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },

  async getPublicSettings() {
    const res = await axiosInstance.get("/settings/public", {
      params: { _t: Date.now() },
    });
    return unwrap<Record<string, any>>(res);
  },

  async updateSettings(payload: Record<string, unknown>) {
    const res = await axiosInstance.patch("/admin/settings", payload, {
      withCredentials: true,
      headers: authHeaders(),
    });
    return unwrap<Record<string, any>>(res);
  },
};
