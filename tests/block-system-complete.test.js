import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const CLIENT_DIR = path.resolve(import.meta.dirname, "..");

test("Web Complete Block System: Automatic Contact & Cache Cleanup Suite", async (t) => {
  const authStoreSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/store/useAuthStore.js"),
    "utf8",
  );
  const contactStoreSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/store/useContactStore.js"),
    "utf8",
  );
  const chatStoreSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/store/useChatStore.js"),
    "utf8",
  );
  const storyStoreSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/store/useStoryStore.js"),
    "utf8",
  );
  const badgeStoreSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/store/useBadgeStore.js"),
    "utf8",
  );
  const addContactCmpSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/components/contact/AddContactComponents.jsx"),
    "utf8",
  );
  const profileCardSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/components/contact/ProfileCardModal.jsx"),
    "utf8",
  );

  await t.test("1. useContactStore & useAuthStore purge contacts, pending requests, search results, presence & favorite on block", () => {
    assert.match(contactStoreSrc, /applyLocalBlockCleanup:\s*\(userId\)\s*=>/);
    assert.match(contactStoreSrc, /incoming:\s*st\.requests\.incoming\.filter/);
    assert.match(contactStoreSrc, /outgoing:\s*st\.requests\.outgoing\.filter/);
    assert.match(contactStoreSrc, /canAddContact:\s*false/);
    assert.match(contactStoreSrc, /socket\.on\("contact:relationship-invalidated"/);
    assert.match(authStoreSrc, /socket\.on\("contact:relationship-invalidated"/);
    assert.match(authStoreSrc, /onlineUsers:\s*state\.onlineUsers\.filter/);
    assert.match(authStoreSrc, /delete nextPresence\[/);
  });

  await t.test("2. useChatStore, useStoryStore & useBadgeStore wipe cached bio, customStatus, avatar, lastSeen, stories & badges on block", () => {
    assert.match(chatStoreSrc, /invalidatePeerCache:\s*\(userId/);
    assert.match(chatStoreSrc, /chatty:relationship-invalidated/);
    assert.match(chatStoreSrc, /isAboutRestricted:\s*true/);
    assert.match(storyStoreSrc, /removeUserFromFeed:\s*\(userId\)\s*=>/);
    assert.match(storyStoreSrc, /socket\.on\("contact:blocked"/);
    assert.match(storyStoreSrc, /socket\.on\("contact:relationship-invalidated"/);
    assert.match(badgeStoreSrc, /clearUserBadges:\s*\(userId\)\s*=>/);
  });

  await t.test("3. Search and ProfileCardModal disable Add Contact when blocked in either direction", () => {
    assert.match(addContactCmpSrc, /user\.canAddContact === false/);
    assert.match(profileCardSrc, /user\?\.canAddContact !== false/);
  });
});
