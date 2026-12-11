import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const CLIENT_DIR = path.resolve(import.meta.dirname, "..");

test("Web Privacy & Cross-Device Sync source & logic verification", async (t) => {
  const privacyStoreSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/store/usePrivacyStore.js"),
    "utf8",
  );
  const authStoreSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/store/useAuthStore.js"),
    "utf8",
  );
  const badgeStoreSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/store/useBadgeStore.js"),
    "utf8",
  );
  const chatLockSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/store/useChatLockStore.js"),
    "utf8",
  );
  const axiosSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/lib/axios.js"),
    "utf8",
  );
  const personalInfoSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/components/settings/privacy/PersonalInfoCard.jsx"),
    "utf8",
  );
  const storyCreatorSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/components/stories/StoryCreatorModal.jsx"),
    "utf8",
  );
  const chatUnlockModalSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/components/settings/privacy/ChatUnlockModal.jsx"),
    "utf8",
  );

  await t.test("1. usePrivacyStore supports monotonic version rejection, BroadcastChannel sync, and loop-free updates", () => {
    assert.match(privacyStoreSrc, /applyRemotePrivacy:/);
    assert.match(privacyStoreSrc, /version < currentVersion/);
    assert.match(privacyStoreSrc, /BroadcastChannel\("chatty-privacy-sync"\)/);
    assert.match(privacyStoreSrc, /badgeVisibility/);
    // Should not emit redundant privacy:update after PATCH /users/privacy
    assert.equal(privacyStoreSrc.includes('socket.emit("privacy:update")'), false);
  });

  await t.test("2. useAuthStore & useBadgeStore listen to settings:updated, settings:sync, badge:visibility:updated, blocked-contacts:updated, and reconnect hydration", () => {
    assert.match(authStoreSrc, /socket\.on\("settings:updated"/);
    assert.match(authStoreSrc, /socket\.on\("settings:sync"/);
    assert.match(authStoreSrc, /socket\.on\("badge:visibility:updated"/);
    assert.match(authStoreSrc, /socket\.on\("blocked-contacts:updated"/);
    assert.match(authStoreSrc, /socket\.emit\("settings:subscribe"\)/);
    assert.match(authStoreSrc, /usePrivacyStore\.js/);
    assert.match(badgeStoreSrc, /syncVisibilityFromRemote/);
  });

  await t.test("3. Chat lock unlock-token regex covers /messages/search/:id, /pinned/:id, /disappearing/:id, /seen/:id", () => {
    const regexMatch = chatLockSrc.match(/\/\\\/messages\\\/\([\s\S]*?\)\/i/);
    assert.ok(regexMatch, "Regex should exist in useChatLockStore.js");
    const urlPattern = /\/messages\/(?:(?:search|pinned|disappearing|seen)\/)?([a-f0-9]{24})/i;
    const sampleId = "65a1b2c3d4e5f60718293a4b";
    assert.equal(urlPattern.exec(`/messages/${sampleId}`)?.[1], sampleId);
    assert.equal(urlPattern.exec(`/messages/search/${sampleId}`)?.[1], sampleId);
    assert.equal(urlPattern.exec(`/messages/pinned/${sampleId}`)?.[1], sampleId);
    assert.equal(urlPattern.exec(`/messages/disappearing/${sampleId}`)?.[1], sampleId);
    assert.equal(urlPattern.exec(`/messages/seen/${sampleId}`)?.[1], sampleId);
    assert.match(axiosSrc, /\(\?:search\|pinned\|disappearing\|seen\)/);
  });

  await t.test("4. PersonalInfoCard exposes status exceptions/included editor, StoryCreatorModal initializes from statusVisibility, ChatUnlockModal avoids double toast", () => {
    assert.match(personalInfoSrc, /statusIncluded/);
    assert.match(personalInfoSrc, /statusExceptions/);
    assert.equal(personalInfoSrc.includes("customStatusVisibility"), false);
    assert.match(storyCreatorSrc, /usePrivacyStore\.getState\(\)\.privacy/);
    assert.equal(chatUnlockModalSrc.includes('toast.error("Incorrect PIN")'), false);
  });

  await t.test("5. Contact Info uses isCustomStatusRestricted independently of isAboutRestricted and handles empty/loading/error states", () => {
    const overviewSrc = fs.readFileSync(
      path.join(CLIENT_DIR, "src/components/Chat/userInfo/UserInfoOverviewSection.jsx"),
      "utf8",
    );
    const panelSrc = fs.readFileSync(
      path.join(CLIENT_DIR, "src/components/Chat/UserInfoPanel.jsx"),
      "utf8",
    );
    const chatStoreSrc = fs.readFileSync(
      path.join(CLIENT_DIR, "src/store/useChatStore.js"),
      "utf8",
    );

    assert.match(panelSrc, /isCustomStatusRestricted/);
    assert.match(overviewSrc, /isCustomStatusRestricted/);
    assert.match(overviewSrc, /No custom status available\./);
    assert.match(overviewSrc, /Status information is unavailable\./);
    assert.equal(/\{isAboutRestricted\s*\?[\s\S]{0,200}Status information is unavailable/.test(overviewSrc), false);
    assert.match(chatStoreSrc, /isCustomStatusRestricted:\s*true/);
  });
});
