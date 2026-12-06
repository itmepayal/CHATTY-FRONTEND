import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, "..");

const files = [
  ["adminApi.ts", "src/admin/services/adminApi.ts", "ts"],
  ["AdminStatusBadge.tsx", "src/admin/components/AdminStatusBadge.tsx", "tsx"],
  ["AdminBadgesPage.tsx", "src/admin/pages/AdminBadgesPage.tsx", "tsx"],
  ["badgeConstants.ts", "src/admin/components/badges/badgeConstants.ts", "ts"],
  ["BadgeVisual.tsx", "src/admin/components/badges/BadgeVisual.tsx", "tsx"],
  ["BadgeFormModal.tsx", "src/admin/components/badges/BadgeFormModal.tsx", "tsx"],
  ["BadgeAwardModal.tsx", "src/admin/components/badges/BadgeAwardModal.tsx", "tsx"],
  ["BadgeDeleteModal.tsx", "src/admin/components/badges/BadgeDeleteModal.tsx", "tsx"],
  ["BadgeDetailDrawer.tsx", "src/admin/components/badges/BadgeDetailDrawer.tsx", "tsx"],
  ["BadgeUserAwardsTab.tsx", "src/admin/components/badges/BadgeUserAwardsTab.tsx", "tsx"],
  ["BadgeAutomationTab.tsx", "src/admin/components/badges/BadgeAutomationTab.tsx", "tsx"],
  ["BadgeAuditLogsTab.tsx", "src/admin/components/badges/BadgeAuditLogsTab.tsx", "tsx"],
  ["useBadgeStore.js", "src/store/useBadgeStore.js", "js"],
  ["IllustratedBadge.jsx", "src/components/badges/IllustratedBadge.jsx", "jsx"],
  ["AchievementCard.jsx", "src/components/badges/AchievementCard.jsx", "jsx"],
  ["BadgeDetailModal.jsx", "src/components/badges/BadgeDetailModal.jsx", "jsx"],
  ["UserInfoBadgesSection.jsx", "src/components/Chat/userInfo/UserInfoBadgesSection.jsx", "jsx"],
];

const sources = Object.fromEntries(
  files.map(([name, rel, loader]) => [
    name,
    {
      src: fs.readFileSync(path.join(clientRoot, rel), "utf8"),
      loader,
    },
  ]),
);

describe("CHATTY Enterprise Super Admin Badges UI & API Verification", () => {
  it("compiles all badge admin governance components, stores, and client badge components cleanly via esbuild", () => {
    for (const [name, { src, loader }] of Object.entries(sources)) {
      const result = transformSync(src, { loader, format: "esm" });
      assert.ok(result.code.length > 0, `Expected compiled output for ${name}`);
    }
  });

  it("renders contact badges from the selected user's privacy-filtered response and handles all request states", () => {
    const source = sources["UserInfoBadgesSection.jsx"].src;
    assert.match(source, /const userKey = String\(userId/);
    assert.match(source, /fetchUserBadges\(userKey\)/);
    assert.match(source, /status\?\.loading/);
    assert.match(source, /status\?\.error/);
    assert.match(source, /data\?\.visibility === "hidden"/);
    assert.match(source, /No badges earned yet/);
    assert.match(source, /This user's badges aren't available to you/);
    assert.match(source, /<AchievementCard/);
    assert.match(source, /<BadgeDetailModal/);
    assert.match(source, /readOnly/);
  });

  it("exposes all enterprise badge governance API methods in adminApi.ts", () => {
    const api = sources["adminApi.ts"].src;
    for (const method of [
      "getBadgesOverview",
      "listAdminBadges",
      "getAdminBadgeDetail",
      "getBadgeRecipients",
      "createBadge",
      "uploadBadgeArtwork",
      "updateBadge",
      "updateBadgeStatus",
      "updateBadgeEligibility",
      "bulkBadgeAction",
      "deleteBadge",
      "searchBadgeUsers",
      "listBadgeAwards",
      "getUserBadgeProfile",
      "awardBadge",
      "revokeBadge",
      "restoreBadgeAward",
      "getBadgeAutomation",
      "updateBadgeAutomation",
      "getBadgeAuditLogs",
    ]) {
      assert.ok(api.includes(method), `adminApi.ts must define ${method}`);
    }
  });

  it("supports draft, disabled, archived, restored, manual, and automatic status badges", () => {
    const statusSrc = sources["AdminStatusBadge.tsx"].src;
    for (const key of ["draft:", "disabled:", "archived:", "restored:", "manual:", "automatic:"]) {
      assert.ok(statusSrc.includes(key), `AdminStatusBadge must support ${key}`);
    }
  });

  it("reuses AdminStatCard, AdminTableToolbar (search/filters/actions), AdminRoleBadge, StateKeyValueList, and zero raw JSON.stringify", () => {
    const pageSrc = sources["AdminBadgesPage.tsx"].src;
    const detailSrc = sources["BadgeDetailDrawer.tsx"].src;
    const auditSrc = sources["BadgeAuditLogsTab.tsx"].src;
    const awardsSrc = sources["BadgeUserAwardsTab.tsx"].src;

    assert.match(pageSrc, /<AdminStatCard/);
    assert.match(pageSrc, /<AdminRoleBadge/);
    assert.match(pageSrc, /visibilityFilter/);
    assert.match(pageSrc, /<AdminTableToolbar[\s\S]*?search=\{/);
    assert.match(awardsSrc, /<AdminTableToolbar[\s\S]*?search=\{/);
    assert.match(auditSrc, /<AdminTableToolbar[\s\S]*?search=\{/);
    assert.match(auditSrc, /StateKeyValueList/);
    assert.doesNotMatch(auditSrc, /JSON\.stringify/);

    for (const label of [
      "Total Badges",
      "Active Badges",
      "Disabled Badges",
      "Draft Badges",
      "Total Awarded",
      "Unique Recipients",
      "Revoked Awards",
      "Most Popular",
      "Badge Catalog",
      "User Awards",
      "Automation & Rules",
      "Audit History",
      "chatty:admin-badge-updated",
    ]) {
      assert.ok(pageSrc.includes(label), `AdminBadgesPage must include "${label}"`);
    }

    for (const tabLabel of [
      "Overview",
      "Configuration",
      "Eligibility Rules",
      "Awarded Users",
      "Revoked Awards",
      "Activity History",
      "Audit Logs",
    ]) {
      assert.ok(detailSrc.includes(tabLabel), `BadgeDetailDrawer must include "${tabLabel}" tab`);
    }
  });
});
