import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, Wrench, Clock, ShieldCheck } from "lucide-react";
import { ChattyLogo } from "./ChattyLogo";
import { DEFAULT_PUBLIC_CONFIG } from "../../store/usePlatformConfigStore";
import { formatCountdown, formatScheduleTimestamps, getRemainingMs } from "../../utils/countdown";

export const MaintenanceScreen = ({
  message,
  endAt = null,
  onRetry,
}) => {
  const [retrying, setRetrying] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoRetriedForRef = useRef(null);

  useEffect(() => {
    if (!endAt) return undefined;
    setNowMs(Date.now());
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [endAt]);

  const remainingMs = getRemainingMs(endAt, nowMs);
  const countdown = formatCountdown(endAt, nowMs);
  const expectedBackLocal = formatScheduleTimestamps(endAt)?.localLabel ?? null;

  useEffect(() => {
    if (!endAt || remainingMs === null || remainingMs > 0) return;
    if (autoRetriedForRef.current === endAt) return;
    autoRetriedForRef.current = endAt;
    if (typeof onRetry === "function") {
      void onRetry();
    }
  }, [endAt, remainingMs, onRetry]);

  const displayMessage =
    typeof message === "string" && message.trim()
      ? message.trim()
      : DEFAULT_PUBLIC_CONFIG.maintenanceMessage;

  const handleRetry = async () => {
    if (retrying || typeof onRetry !== "function") return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-base-200/60 text-base-content flex items-center justify-center p-4 sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -left-24 -top-24 size-96 rounded-full bg-primary/12 blur-3xl" />
        <div className="absolute -right-24 -bottom-24 size-96 rounded-full bg-warning/12 blur-3xl" />
      </div>

      <section
        aria-labelledby="maintenance-heading"
        className="relative z-10 w-full max-w-lg rounded-3xl border border-base-300 bg-base-100/95 backdrop-blur-xl shadow-2xl p-6 sm:p-10 text-center space-y-6"
      >
        {/* Chatty Branding */}
        <div className="flex flex-col items-center gap-3">
          <div className="inline-flex items-center gap-2.5 rounded-2xl bg-base-200/80 border border-base-300 px-3.5 py-2 shadow-xs">
            <ChattyLogo className="size-7" />
            <span className="text-lg font-extrabold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
              Chatty
            </span>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full border border-warning/35 bg-warning/10 px-3 py-1 text-xs font-semibold text-warning">
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-warning opacity-75 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-warning" />
            </span>
            Maintenance in Progress
          </span>
        </div>

        {/* Animated Maintenance Illustration */}
        <div className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-primary/10 border border-primary/20 text-primary shadow-inner">
          <Wrench className="size-9 animate-pulse motion-reduce:animate-none" />
        </div>

        {/* Primary Heading & Backend-Configured Message */}
        <div className="space-y-2.5">
          <h1
            id="maintenance-heading"
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-base-content"
          >
            We&apos;ll Be Back Soon!
          </h1>
          <p className="text-sm sm:text-[15px] font-medium text-base-content/90 leading-relaxed">
            {displayMessage}
          </p>
          <p className="text-xs sm:text-sm text-base-content/65 leading-relaxed">
            Our team is working to improve your experience. Please check back
            shortly.
          </p>
        </div>

        {/* Scheduled End Countdown & Expected Back Time */}
        {countdown && expectedBackLocal && (
          <div className="flex flex-col items-center gap-2">
            <div className="inline-flex items-center justify-center gap-2 rounded-xl border border-base-300 bg-base-200/60 px-4 py-2 text-xs font-medium text-base-content/85">
              <Clock className="size-3.5 text-primary shrink-0" />
              <span>Expected back at {expectedBackLocal}</span>
            </div>
            <div className="inline-flex items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-semibold text-primary tabular-nums">
              <span>
                {remainingMs !== null && remainingMs <= 0
                  ? "Scheduled end reached — checking status..."
                  : `Auto-ending in ${countdown}`}
              </span>
            </div>
          </div>
        )}

        {/* Try Again & Admin Recovery Actions */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="btn btn-primary w-full sm:w-auto rounded-xl gap-2"
          >
            <RefreshCw
              className={`size-4 ${retrying ? "animate-spin" : ""}`}
            />
            {retrying ? "Checking Status..." : "Try Again"}
          </button>

          <Link
            to="/admin/login"
            className="btn btn-ghost border border-base-300 w-full sm:w-auto rounded-xl gap-2 text-xs"
          >
            <ShieldCheck className="size-4 text-primary" />
            Admin Recovery
          </Link>
        </div>
      </section>
    </main>
  );
};
