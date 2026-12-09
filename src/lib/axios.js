import axios from "axios";
import { API_URL } from "../config/env.config.js";
import { getBrowserDeviceId } from "./appLockStorage.js";

export const axiosInstance = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    Accept: "application/json",
  },
});

let isRefreshing = false;
let failedQueue = [];

let unlockTokenProvider = null;
export const setUnlockTokenProvider = (fn) => {
  unlockTokenProvider = fn;
};

axiosInstance.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  if (
    config.data !== undefined &&
    typeof FormData !== "undefined" &&
    !(config.data instanceof FormData) &&
    !config.headers["Content-Type"] &&
    !config.headers["content-type"]
  ) {
    config.headers["Content-Type"] = "application/json";
  }
  if (unlockTokenProvider && !config.headers["X-Chat-Unlock-Token"]) {
    try {
      const token = unlockTokenProvider(config);
      if (token) {
        config.headers["X-Chat-Unlock-Token"] = token;
      }
    } catch {}
  }
  try {
    const deviceId = getBrowserDeviceId();
    if (deviceId && !config.headers["X-Device-Id"]) {
      config.headers["X-Device-Id"] = deviceId;
    }
    if (!config.headers["X-Client-Platform"]) {
      config.headers["X-Client-Platform"] = "web";
    }
  } catch {}
  return config;
});

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

axiosInstance.interceptors.response.use(
  (response) => {
    if (typeof window !== "undefined" && /\/ai\//.test(response.config?.url || "") && !/\/ai\/(usage|memory)/.test(response.config?.url || "")) {
      window.dispatchEvent(new CustomEvent("chatty:ai-usage-updated"));
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    if (typeof window !== "undefined" && /\/ai\//.test(originalRequest?.url || "") && !/\/ai\/(usage|memory)/.test(originalRequest?.url || "") && error?.code !== "ERR_CANCELED") {
      window.dispatchEvent(new CustomEvent("chatty:ai-usage-updated"));
    }

    if (
      error.response?.status === 503 &&
      error.response?.data?.code === "MAINTENANCE_MODE"
    ) {
      if (
        typeof window !== "undefined" &&
        !window.location.pathname.startsWith("/admin")
      ) {
        window.dispatchEvent(
          new CustomEvent("chatty:maintenance-mode", {
            detail: {
              message: error.response.data.message,
              maintenanceEndAt: error.response.data.maintenanceEndAt ?? null,
            },
          }),
        );
      }
      return Promise.reject(error);
    }

    if (
      error.response?.status === 403 &&
      (error.response?.data?.code === "REGISTRATION_CLOSED" ||
        error.response?.data?.code === "REGISTRATION_DISABLED")
    ) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("chatty:registration-disabled"));
      }
      return Promise.reject(error);
    }

    if (error.response?.status === 423) {
      let chatId = null;
      const matchMsg = error.config?.url?.match(
        /\/messages\/(?:(?:search|pinned|disappearing|seen|thread|schedule|location)\/)?([a-f0-9]{24})/i,
      );
      const matchGrp = error.config?.url?.match(/\/groups\/([a-f0-9]{24})/i);
      if (matchMsg) chatId = matchMsg[1];
      else if (matchGrp) chatId = matchGrp[1];
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("chatty:chat-locked", { detail: { chatId } }),
        );
      }
      return Promise.reject(error);
    }

    const isAdminRequest = Boolean(
      originalRequest?.url?.includes("/admin/") ||
      originalRequest?.url?.startsWith("/landing/admin"),
    );

    if (
      !error.response ||
      error.response.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.url?.includes("/auth/login") ||
      originalRequest.url?.includes("/auth/register") ||
      originalRequest.url?.includes("/auth/refresh") ||
      originalRequest.url?.includes("/auth/check") ||
      originalRequest.url?.includes("/admin/auth/login") ||
      originalRequest.url?.includes("/admin/auth/verify-2fa") ||
      originalRequest.url?.includes("/admin/auth/enroll-mfa") ||
      originalRequest.url?.includes("/admin/auth/refresh") ||
      originalRequest.url?.includes("/admin/auth/me")
    ) {
      return Promise.reject(error);
    }

    if (isAdminRequest) {
      let adminToken = null;
      try {
        adminToken = sessionStorage.getItem("chatty-admin-token");
      } catch {}
      if (!adminToken) {
        return Promise.reject(error);
      }

      originalRequest._retry = true;
      try {
        const refreshRes = await axiosInstance.post(
          "/admin/auth/refresh",
          {},
          {
            withCredentials: true,
            headers: { Authorization: `Bearer ${adminToken}` },
          },
        );
        const newToken =
          refreshRes?.data?.data?.token?.accessToken ||
          refreshRes?.data?.token?.accessToken ||
          null;
        if (newToken) {
          try {
            sessionStorage.setItem("chatty-admin-token", newToken);
          } catch {}
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return axiosInstance(originalRequest);
        }
      } catch {}

      try {
        sessionStorage.removeItem("chatty-admin-token");
      } catch {}
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("chatty:admin-auth-expired"));
      }
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      })
        .then(() => axiosInstance(originalRequest))
        .catch((err) => Promise.reject(err));
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      await axiosInstance.post("/auth/refresh", {}, { withCredentials: true });
      processQueue(null);
      return axiosInstance(originalRequest);
    } catch (refreshErr) {
      processQueue(refreshErr, null);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("chatty:session-revoked"));
      }
      return Promise.reject(refreshErr);
    } finally {
      isRefreshing = false;
    }
  },
);
