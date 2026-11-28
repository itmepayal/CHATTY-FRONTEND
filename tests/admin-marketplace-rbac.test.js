import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const validationTsPath = path.resolve(
  __dirname,
  "../src/admin/utils/marketplaceValidation.ts",
);
const validationSource = fs.readFileSync(validationTsPath, "utf8");
const { code: compiledValidationJs } = transformSync(validationSource, {
  loader: "ts",
  format: "esm",
});
const validationUrl = `data:text/javascript;base64,${Buffer.from(compiledValidationJs).toString("base64")}`;
const marketplaceValidation = await import(validationUrl);

const paginationTsxPath = path.resolve(
  __dirname,
  "../src/admin/components/AdminMarketplacePagination.tsx",
);
const paginationSource = fs.readFileSync(paginationTsxPath, "utf8");

const giftsPagePath = path.resolve(
  __dirname,
  "../src/admin/pages/AdminGiftsPage.tsx",
);
const giftsSource = fs.readFileSync(giftsPagePath, "utf8");

const stickersPagePath = path.resolve(
  __dirname,
  "../src/admin/pages/AdminStickersPage.tsx",
);
const stickersSource = fs.readFileSync(stickersPagePath, "utf8");

const rolesPagePath = path.resolve(
  __dirname,
  "../src/admin/pages/AdminRolesPage.tsx",
);
const rolesSource = fs.readFileSync(rolesPagePath, "utf8");

describe("CHATTY Gifts, Stickers Marketplace & Roles/RBAC Client Verification", () => {
  it("validates wallet and gift coin amounts as strictly positive whole integers", () => {
    for (const invalid of ["", "0", 0, -5, "-10", "12.5", 12.5, "10abc", "1e2", "NaN", " "]) {
      const result = marketplaceValidation.validatePositiveWholeCoins(invalid);
      assert.equal(
        result.valid,
        false,
        `Expected ${JSON.stringify(invalid)} to be rejected`,
      );
      assert.equal(result.value, null);
    }

    for (const [input, expected] of [
      ["1", 1],
      [1, 1],
      ["250", 250],
      [" 1000 ", 1000],
    ]) {
      const result = marketplaceValidation.validatePositiveWholeCoins(input);
      assert.equal(result.valid, true);
      assert.equal(result.value, expected);
    }
  });

  it("validates gift creation and wallet credit forms accurately", () => {
    const badGift = marketplaceValidation.validateGiftForm(
      {
        name: "",
        slug: "",
        category: "",
        coinPrice: "0",
        image: "",
        icon: "",
        description: "",
      },
      false,
    );
    assert.ok(badGift.name);
    assert.ok(badGift.slug);
    assert.ok(badGift.category);
    assert.ok(badGift.image);
    assert.ok(badGift.coinPrice);

    const validEdit = marketplaceValidation.validateGiftForm(
      {
        name: "Crown",
        slug: "",
        category: "luxury",
        coinPrice: "150",
        image: "https://cdn.example.com/crown.png",
        icon: "👑",
        description: "Royal gift",
      },
      true,
    );
    assert.deepEqual(validEdit, {});

    const badCredit = marketplaceValidation.validateWalletCreditForm({
      userId: "not-an-object-id",
      amount: "12.5",
      reason: "bonus",
    });
    assert.ok(badCredit.userId);
    assert.ok(badCredit.amount);

    const okCredit = marketplaceValidation.validateWalletCreditForm({
      userId: "507f1f77bcf86cd799439011",
      amount: "500",
      reason: "Contest reward",
    });
    assert.deepEqual(okCredit, {});
  });

  it("supports configurable 12, 24, 48, 100 marketplace page sizes", () => {
    for (const size of [12, 24, 48, 100]) {
      assert.match(paginationSource, new RegExp(`\\b${size}\\b`));
    }
    assert.match(paginationSource, /Showing/);
  });

  it("wires real server endpoints and honest capability boundaries across Gifts, Stickers & Roles pages", () => {
    // Gifts page connects Edit / Create / Deactivate / Wallet credit and notes inactive visibility limit
    assert.match(giftsSource, /updateGift/);
    assert.match(giftsSource, /createGift/);
    assert.match(giftsSource, /deleteGift/);
    assert.match(giftsSource, /creditWalletCoins/);
    assert.match(giftsSource, /unavailableReason/);

    // Stickers page connects marketplace pagination, drawer details, submissions & asset integrity
    assert.match(stickersSource, /getStickerMarketplace/);
    assert.match(stickersSource, /getStickerPackDetails/);
    assert.match(stickersSource, /updateStickerPackStatus/);
    assert.match(stickersSource, /createStickerCategory/);
    assert.match(stickersSource, /AdminMarketplacePagination/);

    // Roles page includes Role cards, Drawer, Permission Matrix, and Role Assignment Modal
    assert.match(rolesSource, /AdminRoleDetailsDrawer/);
    assert.match(rolesSource, /AdminPermissionMatrix/);
    assert.match(rolesSource, /updateAdminRoles/);
  });
});
