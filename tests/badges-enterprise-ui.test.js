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
  ["badgeArtworkRegistry.jsx", "src/components/badges/badgeArtworkRegistry.jsx", "jsx"],
  ["BadgesSection.jsx", "src/components/badges/BadgesSection.jsx", "jsx"],
  ["AchievementCard.jsx", "src/components/badges/AchievementCard.jsx", "jsx"],
  ["BadgeDetailModal.jsx", "src/components/badges/BadgeDetailModal.jsx", "jsx"],
  ["ProfileAchievementsShowcase.jsx", "src/components/profile/sections/ProfileAchievementsShowcase.jsx", "jsx"],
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

  it("enforces cross-platform badge artwork, categories, details, error states, and store lifecycle parity", () => {
    const badgesSectionSrc = sources["BadgesSection.jsx"].src;
    const modalSrc = sources["BadgeDetailModal.jsx"].src;
    const storeSrc = sources["useBadgeStore.js"].src;
    const registrySrc = sources["badgeArtworkRegistry.jsx"].src;
    const showcaseSrc = sources["ProfileAchievementsShowcase.jsx"].src;

    const mobileRegistryPath = path.resolve(clientRoot, "../application/src/components/badges/badgeArtworkRegistry.tsx");
    const mobileRegistrySrc = fs.readFileSync(mobileRegistryPath, "utf8");

    const requiredSlugs = [
      "first_message",
      "chat_enthusiast",
      "chat_master",
      "social_butterfly",
      "group_creator",
      "community_builder",
      "story_creator",
      "streak_master",
      "generous_heart",
      "sticker_collector",
      "early_adopter",
      "verified_official",
      "vip_member",
      "friendly_face",
      "reply_champion",
      "group_leader",
      "story_star",
      "sticker_lover",
      "default",
    ];
    for (const slug of requiredSlugs) {
      assert.ok(registrySrc.includes(`${slug}:`), `Web artwork registry missing slug: ${slug}`);
      assert.ok(mobileRegistrySrc.includes(`${slug}:`), `Mobile artwork registry missing slug: ${slug}`);
    }
    assert.ok(registrySrc.includes('"storyteller"'), "Web artwork registry missing storyteller alias");
    assert.ok(mobileRegistrySrc.includes('"storyteller"'), "Mobile artwork registry missing storyteller alias");

    assert.match(badgesSectionSrc, /"activity"/);
    assert.match(badgesSectionSrc, /"admin_awarded"/);
    assert.match(badgesSectionSrc, /openBadgeDetail/);
    assert.match(badgesSectionSrc, /badgeLoadError/);

    assert.match(modalSrc, /rewards\?\.title/);
    assert.match(modalSrc, /Visibility/);
    assert.match(modalSrc, /How to earn it/);
    assert.match(modalSrc, /requirementDescription/);
    assert.match(modalSrc, /unlockCondition/);
    assert.match(modalSrc, /Current Progress/);
    assert.match(modalSrc, /Remaining/);

    assert.match(storeSrc, /setActiveUser:/);
    assert.match(storeSrc, /reset:/);
    assert.match(storeSrc, /catalogError:/);
    assert.match(storeSrc, /myBadgesError:/);
    assert.match(storeSrc, /achievementsError:/);

    assert.doesNotMatch(showcaseSrc, /\|\|\s*13\b/);
    assert.match(storeSrc, /handleRealtimeVisibilityUpdate:/);
    assert.match(storeSrc, /refreshCachedUserBadges:/);

    const giftStoreSrc = fs.readFileSync(path.join(clientRoot, "src/store/useGiftStore.js"), "utf8");
    const giftModalSrc = fs.readFileSync(path.join(clientRoot, "src/components/Chat/gift/GiftMarketplaceModal.jsx"), "utf8");
    const appSrc = fs.readFileSync(path.join(clientRoot, "src/App.jsx"), "utf8");
    assert.doesNotMatch(giftStoreSrc, /balance:\s*500\b/);
    assert.doesNotMatch(giftModalSrc, /LOCAL_FALLBACK_GIFTS/);
    assert.match(giftModalSrc, /Paid Coin Recharge Not Enabled/);
    assert.match(appSrc, /path="\/gifts"/);
    assert.match(appSrc, /wallet:balance-updated/);
    assert.match(appSrc, /wallet:transaction-created/);
  });

  it("wires Gift Store, Store, and Wallets inside Web Settings and protected App routes", () => {
    const settingsSrc = fs.readFileSync(path.join(clientRoot, "src/pages/SettingsPage.jsx"), "utf8");
    const appSrc = fs.readFileSync(path.join(clientRoot, "src/App.jsx"), "utf8");
    const giftsPageSrc = fs.readFileSync(path.join(clientRoot, "src/pages/GiftsPage.jsx"), "utf8");
    const storePageSrc = fs.readFileSync(path.join(clientRoot, "src/pages/StorePage.jsx"), "utf8");
    const stickerModalSrc = fs.readFileSync(path.join(clientRoot, "src/components/stickers/StickerMarketplaceModal.jsx"), "utf8");

    assert.match(settingsSrc, /label:\s*"Gift Store"[\s\S]*?route:\s*"\/gifts"/);
    assert.match(settingsSrc, /label:\s*"Store"[\s\S]*?route:\s*"\/store"/);
    assert.match(settingsSrc, /label:\s*"Wallets"[\s\S]*?route:\s*"\/wallet"/);
    assert.match(settingsSrc, /if\s*\(target\?\.route\)/);

    assert.match(appSrc, /path="\/gifts"/);
    assert.match(appSrc, /path="\/store"/);
    assert.match(appSrc, /path="\/stickers"/);
    assert.match(appSrc, /path="\/wallet"/);
    assert.match(appSrc, /<GiftsPage defaultTab="wallet" \/>/);

    assert.match(giftsPageSrc, /setActiveTab\(resolvedTab\)/);
    assert.match(storePageSrc, /StickerMarketplaceModal/);
    assert.match(storePageSrc, /asPage=\{true\}/);
    assert.match(stickerModalSrc, /asPage = false/);
  });
});
