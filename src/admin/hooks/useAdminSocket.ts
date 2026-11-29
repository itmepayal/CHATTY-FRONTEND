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
  "admin:group:status",
  "admin:group:deleted",
  "admin:report:created",
  "admin:report:updated",
  "admin:call:ended",
  "admin:ai:usage",
  "admin:session:revoked",
  "admin:session:revoked_all",
  "admin:role:updated",
  "admin:settings:updated",
];

export const useAdminSocket = () => {
  const adminUser = useAdminStore((s) => s.adminUser);
  const setSocketConnected = useAdminStore((s) => s.setSocketConnected);
  const pushRealtimeEvent = useAdminStore((s) => s.pushRealtimeEvent);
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
      pushRealtimeEvent("system:health:heartbeat", payload || {});
    });

    for (const evt of ADMIN_SOCKET_EVENTS) {
      sock.on(evt, (payload: Record<string, unknown>) => {
        pushRealtimeEvent(evt, payload || {});
        if (evt === "admin:settings:updated" && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("chatty:admin-settings-updated", { detail: payload }),
          );
        }
      });
    }

    return () => {
      sock.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [adminUser, pushRealtimeEvent, setSocketConnected]);

  return socketRef.current;
};
