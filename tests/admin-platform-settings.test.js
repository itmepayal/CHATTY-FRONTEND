import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { axiosInstance } from "../src/lib/axios.js";
import {
  usePlatformConfigStore,
  getRetryBackoffDelayMs,
  clearLegacyPlatformStorage,
} from "../src/store/usePlatformConfigStore.js";
import { selectRegistrationState } from "../src/hooks/useRegistrationState.js";
import {
  formatCountdown,
  formatScheduleTimestamps,
  getRemainingMs,
} from "../src/utils/countdown.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const readClient = (relPath) =>
  fs.readFileSync(path.resolve(__dirname, "..", relPath), "utf8");

describe("CHATTY Enterprise Platform Settings Frontend Verification", () => {
  const settingsPageSource = readClient("src/admin/pages/AdminSettingsPage.tsx");
  const adminLayoutSource = readClient("src/admin/layouts/AdminLayout.tsx");
  const adminDashboardSource = readClient("src/admin/pages/AdminDashboardPage.tsx");
  const configStoreSource = readClient("src/store/usePlatformConfigStore.js");
  const maintenanceScreenSource = readClient("src/components/common/MaintenanceScreen.jsx");
  const appSource = readClient("src/App.jsx");
  const loginSource = readClient("src/pages/auth/LoginPage.jsx");
  const registerSource = readClient("src/pages/auth/RegisterPage.jsx");
  const guardSource = readClient("src/components/common/RegistrationGuard.jsx");
  const linkSource = readClient("src/components/common/RegistrationLink.jsx");
  const hookSource = readClient("src/hooks/useRegistrationAllowed.js");
  const stateHookSource = readClient("src/hooks/useRegistrationState.js");
  const statusBannerSource = readClient("src/components/common/RegistrationStatusWarning.jsx");
  const swSource = readClient("public/sw.js");
  const axiosSource = readClient("src/lib/axios.js");
  const authStoreSource = readClient("src/store/useAuthStore.js");
  const aiStudioSource = readClient("src/components/ai/AiStudioDashboard.jsx");
  const storyTraySource = readClient("src/components/stories/StoryTray.jsx");
  const landingFiles = [
    "src/components/landing/LandingNavbar.jsx",
    "src/components/landing/HeroSection.jsx",
    "src/components/landing/CtaSection.jsx",
    "src/components/landing/HowItWorksSection.jsx",
    "src/components/landing/PrivacySection.jsx",
    "src/components/landing/LandingFooter.jsx",
  ].map((p) => [p, readClient(p)]);

  it("enforces bounds (2..1000 whole integer, 300-char banner) and avoids localStorage persistence", () => {
    assert.match(settingsPageSource, /BANNER_MAX_LEN = 300/);
    assert.doesNotMatch(settingsPageSource, /RETURN_MAX_LEN/);
    assert.match(settingsPageSource, /CAP_MIN = 2/);
    assert.match(settingsPageSource, /CAP_MAX = 1000/);
    assert.match(settingsPageSource, /\^\\d\+\$/);
    assert.doesNotMatch(
      configStoreSource,
      /persist\(|localStorage\.setItem|sessionStorage\.setItem/,
    );
    assert.doesNotMatch(settingsPageSource, /localStorage/);
  });

  it("fetches /settings/public cleanly without CORS-blocking custom headers, fails open with auto-retry backoff, and bypasses SW cache", () => {
    assert.match(configStoreSource, /\/settings\/public/);
    assert.match(configStoreSource, /normalizePublicConfig/);
    assert.match(configStoreSource, /getRetryBackoffDelayMs/);
    assert.match(configStoreSource, /retrying/);
    assert.doesNotMatch(configStoreSource, /"Cache-Control":\s*"no-cache"/);
    assert.match(configStoreSource, /BroadcastChannel/);
    assert.match(appSource, /getRetryBackoffDelayMs/);
    assert.match(appSource, /platform:settings_updated/);
    assert.match(appSource, /platform:settings:updated/);
    assert.match(appSource, /platform:public-settings-updated/);
    assert.doesNotMatch(appSource, /Unable to verify platform status/);
    assert.match(appSource, /visibilitychange/);
    assert.match(swSource, /url\.pathname\.startsWith\("\/api\/"\)/);
    assert.match(swSource, /url\.pathname\.startsWith\("\/socket\.io\/"\)/);
    assert.match(authStoreSource, /usePlatformConfigStore/);
    assert.match(authStoreSource, /MAINTENANCE_MODE/);
    assert.match(axiosSource, /MAINTENANCE_MODE/);
    assert.match(axiosSource, /REGISTRATION_DISABLED/);
    assert.match(settingsPageSource, /chatty:admin-settings-updated/);
    assert.match(settingsPageSource, /preserveDraftIfDirty/);
    assert.match(settingsPageSource, /remoteUpdateNotice/);
    assert.match(settingsPageSource, /beforeunload/);
    assert.match(settingsPageSource, /status === 409/);
  });

  it("never defaults registrationEnabled to true or maintenanceMode to false while loading and strictly fail-closes /register via RegistrationGuard", () => {
    assert.match(configStoreSource, /registrationEnabled:\s*null/);
    assert.match(configStoreSource, /maintenanceMode:\s*null/);
    assert.match(configStoreSource, /status:\s*"loading"/);
    assert.match(configStoreSource, /Math\.min\(30000,/);
    assert.match(configStoreSource, /isStaleConfigVersion/);
    assert.match(configStoreSource, /cache:\s*"no-store"/);
    assert.match(configStoreSource, /clearLegacyPlatformStorage/);
    assert.match(stateHookSource, /status !== "ready".*"unknown"/);
    assert.match(hookSource, /useRegistrationState/);
    assert.match(guardSource, /useRegistrationAllowed/);
    assert.match(guardSource, /status === "loading"/);
    assert.match(guardSource, /<Navigate to="\/login" replace \/>/);
    assert.doesNotMatch(guardSource, /registrationClosed:\s*true/);
    assert.match(appSource, /<RegistrationGuard>/);
    assert.match(linkSource, /if \(!allowed\)/);
  });

  it("derives LoginPage banner and Sign Up strictly from single source of truth without URL/location state latches", () => {
    assert.match(registerSource, /RegistrationStatusWarning/);
    assert.match(registerSource, /REGISTRATION_DISABLED/);
    assert.match(loginSource, /useRegistrationState/);
    assert.match(loginSource, /registrationState === "closed"/);
    assert.match(loginSource, /registrationState === "open"/);
    assert.doesNotMatch(loginSource, /location\.state\?\.registrationClosed/);
    assert.doesNotMatch(loginSource, /searchParams\.get\("registration"\)/);
    assert.match(loginSource, /RegistrationStatusWarning/);
    assert.match(loginSource, /RegistrationLink/);
    assert.match(statusBannerSource, /Could not verify platform status/);
    assert.match(statusBannerSource, /Retrying/);
    assert.match(statusBannerSource, /Admin Recovery/);
    for (const [name, src] of landingFiles) {
      assert.match(
        src,
        /RegistrationLink|useRegistrationAllowed/,
        `Expected ${name} to gate /register CTA on RegistrationLink or useRegistrationAllowed`,
      );
    }
  });

  it("renders branded MaintenanceScreen across public/app routes and displays ACTIVE/INACTIVE and OPEN/CLOSED status in Admin UI", () => {
    assert.match(appSource, /platformConfig\.maintenanceMode === true && !isAdminSession/);
    assert.match(appSource, /<MaintenanceScreen/);
    assert.match(maintenanceScreenSource, /ChattyLogo/);
    assert.match(maintenanceScreenSource, /We&apos;ll Be Back Soon!/);
    assert.match(maintenanceScreenSource, /Maintenance in Progress/);
    assert.match(maintenanceScreenSource, /Expected back at \{expectedBackLocal\}/);
    assert.match(maintenanceScreenSource, /Try Again/);
    assert.match(maintenanceScreenSource, /Admin Recovery/);
    assert.match(adminLayoutSource, /Maintenance Mode: ACTIVE/);
    assert.match(adminDashboardSource, /Maintenance Mode:/);
    assert.match(settingsPageSource, /"ACTIVE"/);
    assert.match(settingsPageSource, /"INACTIVE"/);
    assert.match(settingsPageSource, /"OPEN"/);
    assert.match(settingsPageSource, /"CLOSED"/);
    assert.match(settingsPageSource, /Unsaved changes/);
    assert.match(settingsPageSource, /Save changes/);
    assert.match(
      settingsPageSource,
      /This will block all non-admin users immediately\. Continue\?/,
    );
    assert.match(aiStudioSource, /!aiAssistantEnabled/);
    assert.match(storyTraySource, /!storiesEnabled/);
    assert.doesNotMatch(appSource, /dangerouslySetInnerHTML/);
    assert.doesNotMatch(maintenanceScreenSource, /dangerouslySetInnerHTML/);
    assert.doesNotMatch(settingsPageSource, /dangerouslySetInnerHTML/);
  });

  it("enforces mutually exclusive open/closed/unknown registration states, closed<->open transitions, legacy storage cleanup, and ignores stale lower-configVersion payloads", async () => {
    assert.equal(getRetryBackoffDelayMs(0), 5000);
    assert.equal(getRetryBackoffDelayMs(1), 10000);
    assert.equal(getRetryBackoffDelayMs(2), 20000);
    assert.equal(getRetryBackoffDelayMs(3), 30000);
    assert.equal(getRetryBackoffDelayMs(10), 30000);

    // Mock legacy persisted key cleanup
    const removed = [];
    globalThis.localStorage = { removeItem: (k) => removed.push(k) };
    clearLegacyPlatformStorage();
    assert.ok(removed.includes("chatty-platform-config"));
    delete globalThis.localStorage;

    const initial = usePlatformConfigStore.getState();
    assert.equal(initial.config.registrationEnabled, null);
    assert.equal(initial.config.maintenanceMode, null);
    assert.equal(initial.status, "loading");
    assert.equal(selectRegistrationState(initial), "unknown");

    const origGet = axiosInstance.get;
    try {
      // Simulate settings API failure (unknown state)
      axiosInstance.get = async () => {
        throw new Error("Network Error");
      };
      await usePlatformConfigStore.getState().fetchPublicConfig({ force: true });
      const errState = usePlatformConfigStore.getState();
      assert.equal(errState.status, "error");
      assert.equal(selectRegistrationState(errState), "unknown");
      assert.equal(errState.retryCount, 1);

      // Recovery -> closed state
      axiosInstance.get = async () => ({
        data: {
          data: {
            settings: {
              maintenanceMode: false,
              registrationEnabled: false,
              configVersion: 3,
            },
          },
        },
      });
      await usePlatformConfigStore
        .getState()
        .fetchPublicConfig({ force: true, isRetry: true });
      const closedState = usePlatformConfigStore.getState();
      assert.equal(closedState.status, "ready");
      assert.equal(closedState.retryCount, 0);
      assert.equal(closedState.error, null);
      assert.equal(selectRegistrationState(closedState), "closed");

      // closed -> open via newer version
      usePlatformConfigStore.getState().applyPublicConfig({
        maintenanceMode: false,
        registration: { open: true },
        configVersion: 4,
      });
      assert.equal(selectRegistrationState(usePlatformConfigStore.getState()), "open");
      assert.equal(usePlatformConfigStore.getState().config.configVersion, 4);

      // open -> closed via newer version
      usePlatformConfigStore.getState().applyPublicConfig({
        maintenanceMode: false,
        registration: { open: false },
        configVersion: 5,
      });
      assert.equal(selectRegistrationState(usePlatformConfigStore.getState()), "closed");
      assert.equal(usePlatformConfigStore.getState().config.configVersion, 5);

      // Stale lower-configVersion socket/broadcast payload (v3) MUST be ignored
      usePlatformConfigStore.getState().applyPublicConfig({
        maintenanceMode: false,
        registration: { open: true },
        configVersion: 3,
      });
      assert.equal(selectRegistrationState(usePlatformConfigStore.getState()), "closed");
      assert.equal(usePlatformConfigStore.getState().config.configVersion, 5);

      // Stale lower-configVersion HTTP response (v2) MUST also be ignored
      axiosInstance.get = async () => ({
        data: {
          data: {
            settings: {
              maintenanceMode: false,
              registrationEnabled: true,
              configVersion: 2,
            },
          },
        },
      });
      await usePlatformConfigStore.getState().fetchPublicConfig({ force: true });
      assert.equal(selectRegistrationState(usePlatformConfigStore.getState()), "closed");
      assert.equal(usePlatformConfigStore.getState().config.configVersion, 5);
    } finally {
      axiosInstance.get = origGet;
    }
  });

  it("formats live countdowns accurately and wires scheduled reopen/end controls without localStorage", () => {
    const base = Date.UTC(2026, 0, 1, 12, 0, 0);
    assert.equal(formatCountdown(null, base), null);
    assert.equal(formatCountdown("bad-date", base), null);
    assert.equal(formatCountdown(new Date(base - 1000).toISOString(), base), "0s");
    assert.equal(formatCountdown(new Date(base + 45_000).toISOString(), base), "45s");
    assert.equal(
      formatCountdown(new Date(base + (2 * 60 + 5) * 1000).toISOString(), base),
      "2m 5s",
    );
    assert.equal(
      formatCountdown(new Date(base + (3 * 3600 + 4 * 60 + 9) * 1000).toISOString(), base),
      "3h 4m 9s",
    );
    assert.equal(
      formatCountdown(new Date(base + (2 * 86400 + 5 * 3600 + 10 * 60) * 1000).toISOString(), base),
      "2d 5h 10m",
    );
    assert.ok(getRemainingMs(new Date(base + 5000).toISOString(), base) === 5000);
    const formatted = formatScheduleTimestamps(new Date(base + 60_000).toISOString());
    assert.ok(formatted?.utcLabel?.endsWith("UTC"));

    const reopenIso = new Date(Date.now() + 90_000).toISOString();
    const maintEndIso = new Date(Date.now() + 180_000).toISOString();
    usePlatformConfigStore.getState().applyPublicConfig({
      maintenanceMode: true,
      maintenance: { enabled: true, endAt: maintEndIso },
      registration: { open: false, reopenAt: reopenIso },
      configVersion: 99,
    });
    const cfg = usePlatformConfigStore.getState().config;
    assert.equal(cfg.registrationReopenAt, reopenIso);
    assert.equal(cfg.maintenanceEndAt, maintEndIso);

    assert.match(settingsPageSource, /Reopen automatically at/);
    assert.match(settingsPageSource, /End maintenance automatically at/);
    assert.match(settingsPageSource, /Expected back at/);
    assert.match(maintenanceScreenSource, /Auto-ending in \$\{countdown\}/);
    assert.match(appSource, /platformConfig\.registrationReopenAt/);
    assert.match(appSource, /platformConfig\.maintenanceEndAt/);
  });
});
