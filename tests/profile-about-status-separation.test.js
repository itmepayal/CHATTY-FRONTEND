import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const CLIENT_DIR = path.resolve(import.meta.dirname, "..");

test("Web Client About vs Custom Status Independence & Real-Time Sync Suite", async (t) => {
  const profilePageSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/pages/ProfilePage.jsx"),
    "utf8",
  );
  const infoSectionSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/components/profile/sections/ProfileInfoSection.jsx"),
    "utf8",
  );
  const drawerSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/components/profile/drawers/ProfileEditDrawer.jsx"),
    "utf8",
  );
  const tokensSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/components/profile/common/ProfileTokens.js"),
    "utf8",
  );
  const authStoreSrc = fs.readFileSync(
    path.join(CLIENT_DIR, "src/store/useAuthStore.js"),
    "utf8",
  );

  await t.test("1. ProfileTokens & ProfilePage keep bio and customStatus as separate fields, validators, and diff payloads", () => {
    assert.match(tokensSrc, /export const BIO_MAX = 160/);
    assert.match(tokensSrc, /export const STATUS_MAX = 120/);

    assert.match(profilePageSrc, /bio:\s*user\?\.bio \|\| ""/);
    assert.match(profilePageSrc, /customStatus:\s*user\?\.customStatus \|\| ""/);
    assert.match(profilePageSrc, /value !== initialForm\[key\]/);
    assert.match(profilePageSrc, /buildUpdatePayload\(form, initialForm\)/);
    assert.match(profilePageSrc, /customStatus:\s*\(v\)\s*=>/);
  });

  await t.test("2. ProfileInfoSection and ProfileEditDrawer render separate About and Custom status inputs", () => {
    assert.match(infoSectionSrc, /id="bio"[\s\S]*name="bio"[\s\S]*value=\{form\.bio\}/);
    assert.match(
      infoSectionSrc,
      /id="customStatus"[\s\S]*name="customStatus"[\s\S]*value=\{form\.customStatus \|\| ""\}/,
    );
    assert.match(drawerSrc, /id="drawer-input-bio"[\s\S]*name="bio"/);
    assert.match(
      drawerSrc,
      /id="drawer-input-customStatus"[\s\S]*name="customStatus"/,
    );
  });

  await t.test("3. useAuthStore refreshes self profile on user:profile-updated and preserves cleared empty strings", () => {
    assert.match(authStoreSrc, /fetchCurrentUser:\s*async \(\{ silent = false \} = \{\}\)/);
    assert.match(authStoreSrc, /bio:\s*user\.bio \?\? ""/);
    assert.match(authStoreSrc, /customStatus:\s*user\.customStatus \?\? ""/);
    assert.match(authStoreSrc, /socket\.on\("user:profile-updated"/);
    assert.match(authStoreSrc, /get\(\)\.fetchCurrentUser\(\{ silent: true \}\)/);
  });
});
