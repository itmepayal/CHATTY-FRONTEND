import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const readClient = (relPath) =>
  fs.readFileSync(path.resolve(__dirname, "..", relPath), "utf8");

describe("CHATTY Enterprise Platform Settings Frontend Verification", () => {
  const settingsPageSource = readClient("src/admin/pages/AdminSettingsPage.tsx");
  const configStoreSource = readClient("src/store/usePlatformConfigStore.js");
  const appSource = readClient("src/App.jsx");
  const registerSource = readClient("src/pages/auth/RegisterPage.jsx");
  const axiosSource = readClient("src/lib/axios.js");
  const aiStudioSource = readClient("src/components/ai/AiStudioDashboard.jsx");
  const storyTraySource = readClient("src/components/stories/StoryTray.jsx");

  it("enforces bounds (2..1000 whole integer, 300-char banner) and avoids localStorage persistence", () => {
    assert.match(settingsPageSource, /BANNER_MAX_LEN = 300/);
    assert.match(settingsPageSource, /CAP_MIN = 2/);
    assert.match(settingsPageSource, /CAP_MAX = 1000/);
    assert.match(settingsPageSource, /\^\\d\+\$/);
    assert.doesNotMatch(configStoreSource, /localStorage/);
    assert.doesNotMatch(settingsPageSource, /localStorage/);
  });

  it("reads authoritative config from /settings/public, listens to Socket.IO, and preserves unsaved edits on remote update", () => {
    assert.match(configStoreSource, /\/settings\/public/);
    assert.match(appSource, /platform:settings:updated/);
    assert.match(axiosSource, /MAINTENANCE_MODE/);
    assert.match(settingsPageSource, /chatty:admin-settings-updated/);
    assert.match(settingsPageSource, /preserveDraftIfDirty/);
    assert.match(settingsPageSource, /remoteUpdateNotice/);
  });

  it("reflects maintenance, registration, AI Assistant, and Stories toggles across public/app UI safely without dangerouslySetInnerHTML", () => {
    assert.match(appSource, /platformConfig\.maintenanceMode && !isAdminRoute/);
    assert.match(registerSource, /registrationEnabled === false/);
    assert.match(aiStudioSource, /!aiAssistantEnabled/);
    assert.match(storyTraySource, /!storiesEnabled/);
    assert.doesNotMatch(appSource, /dangerouslySetInnerHTML/);
    assert.doesNotMatch(settingsPageSource, /dangerouslySetInnerHTML/);
  });
});
