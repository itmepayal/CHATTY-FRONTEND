import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import { SOCKET_URL } from "../../config/env.config.js";
import { getStoredAdminToken } from "../services/adminApi";
import { useAdminStore } from "../stores/useAdminStore";

const ADMIN_SOCKET_EVENTS = [
  "admin:user:registered",
  "admin:user:updated",
  "admin:user:status",
  "admin:user:deleted",
  "admin:group:created",
  "admin:group:updated",
  "admin:group:suspended",
  "admin:group:restored",
  "admin:group:archived",
  "admin:group:member-added",
  "admin:group:member-removed",
  "admin:group:moderation-updated",
  "admin:group:status",
  "admin:group:deleted",
  "admin:report:created",
  "admin:report:updated",
  "admin:ai_report:created",
  "admin:ai_report:updated",
  "admin:call:created",
  "admin:call:ringing",
  "admin:call:accepted",
  "admin:call:rejected",
  "admin:call:ended",
  "admin:call:participant_joined",
  "admin:call:participant_left",
  "admin:call:quality",
  "admin:calls:feature_disabled",
  "admin:ai:usage",
  "admin:ai:request",
  "admin:ai:config",
  "admin:ai:provider_tested",
  "admin:notification:broadcast",
  "admin:notification:delivery",
  "admin:notification:policy",
  "admin:story:created",
  "admin:story:viewed",
  "admin:story:deleted",
  "admin:session:revoked",
  "admin:session:revoked_all",
  "admin:role:updated",
  "admin:settings:updated",
  "admin:badge:created",
  "admin:badge:updated",
  "admin:badge:status",
  "admin:badge:deleted",
  "admin:badge:awarded",
  "admin:badge:revoked",
  "admin:badge:restored",
  "admin:badge:automation",
];

export const useAdminSocket = () => {
  const adminUser = useAdminStore((s) => s.adminUser);
  const setSocketConnected = useAdminStore((s) => s.setSocketConnected);
  const pushRealtimeEvent = useAdminStore((s) => s.pushRealtimeEvent);
  const setLatestHealthHeartbeat = useAdminStore((s) => s.setLatestHealthHeartbeat);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!adminUser) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketConnected(false);
      return;
    }

    const token = getStoredAdminToken();
    const sock = io(`${SOCKET_URL}/admin`, {
      forceNew: true,
      withCredentials: true,
      transports: ["websocket", "polling"],
      auth: token ? { token } : undefined,
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    });

    socketRef.current = sock;

    sock.on("connect", () => {
      setSocketConnected(true);
    });

    sock.on("disconnect", () => {
      setSocketConnected(false);
    });

    sock.on("system:health:heartbeat", (payload: Record<string, unknown>) => {
      setLatestHealthHeartbeat(payload || {});
    });

    for (const evt of ADMIN_SOCKET_EVENTS) {
      sock.on(evt, (payload: Record<string, unknown>) => {
        pushRealtimeEvent(evt, payload || {});
        if (evt === "admin:settings:updated" && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("chatty:admin-settings-updated", { detail: payload }),
          );
        }
        if (evt.startsWith("admin:badge:") && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("chatty:admin-badge-updated", {
              detail: { event: evt, payload },
            }),
          );
        }
        if (evt.startsWith("admin:ai:") && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("chatty:admin-ai-updated", {
              detail: { event: evt, payload },
            }),
          );
        }
        if (
          (evt.startsWith("admin:report:") || evt.startsWith("admin:ai_report:")) &&
          typeof window !== "undefined"
        ) {
          window.dispatchEvent(
            new CustomEvent("chatty:admin-moderation-updated", {
              detail: { event: evt, payload },
            }),
          );
        }
        if (evt.startsWith("admin:notification:") && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("chatty:admin-notifications-updated", {
              detail: { event: evt, payload },
            }),
          );
        }
        if (evt.startsWith("admin:story:") && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("chatty:admin-stories-updated", {
              detail: { event: evt, payload },
            }),
          );
        }
        if (evt.startsWith("admin:group:") && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("chatty:admin-groups-updated", {
              detail: { event: evt, payload },
            }),
          );
        }
        if (
          (evt.startsWith("admin:call:") || evt === "admin:calls:feature_disabled") &&
          typeof window !== "undefined"
        ) {
          window.dispatchEvent(
            new CustomEvent("chatty:admin-calls-updated", {
              detail: { event: evt, payload },
            }),
          );
        }
        if (
          (evt.startsWith("admin:user:") ||
            evt.startsWith("admin:group:") ||
            evt.startsWith("admin:report:") ||
            evt.startsWith("admin:ai_report:") ||
            evt.startsWith("admin:call:") ||
            evt.startsWith("admin:ai:") ||
            evt.startsWith("admin:story:") ||
            evt.startsWith("admin:notification:") ||
            evt.startsWith("admin:session:")) &&
          typeof window !== "undefined"
        ) {
          window.dispatchEvent(
            new CustomEvent("chatty:admin-analytics-updated", {
              detail: { event: evt, payload },
            }),
          );
          window.dispatchEvent(
            new CustomEvent("chatty:admin-dashboard-updated", {
              detail: { event: evt, payload },
            }),
          );
        }
      });
    }

    return () => {
      sock.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [adminUser, pushRealtimeEvent, setLatestHealthHeartbeat, setSocketConnected]);

  return socketRef.current;
};
