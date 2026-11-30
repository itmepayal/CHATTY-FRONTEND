import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, "..");

const iconsSource = fs.readFileSync(path.join(clientRoot, "src/admin/utils/stickerCategoryIcons.tsx"), "utf8");
const pageSource = fs.readFileSync(path.join(clientRoot, "src/admin/pages/AdminStickersPage.tsx"), "utf8");
const apiSource = fs.readFileSync(path.join(clientRoot, "src/admin/services/adminApi.ts"), "utf8");

describe("CHATTY Stickers Marketplace Frontend Verification", () => {
  it("compiles stickerCategoryIcons.tsx and AdminStickersPage.tsx cleanly via esbuild", () => {
    for (const [name, src] of [
      ["stickerCategoryIcons.tsx", iconsSource],
      ["AdminStickersPage.tsx", pageSource],
    ]) {
      const result = transformSync(src, { loader: "tsx", format: "esm" });
      assert.ok(result.code.length > 0, `Expected compiled output for ${name}`);
    }
  });

  it("registers all 12+ category icons in stickerCategoryIcons.tsx with graceful fallback", () => {
    for (const iconKey of [
      "Flame",
      "Smile",
      "Heart",
      "Cat",
      "Gamepad",
      "PartyPopper",
      "SmilePlus",
      "Briefcase",
      "Sparkles",
      "Tent",
      "Hand",
      "Palette",
    ]) {
      assert.match(iconsSource, new RegExp(`key:\\s*"${iconKey}"`));
    }
    assert.match(iconsSource, /resolveCategoryIcon/);
    assert.match(iconsSource, /return Sparkles;/);
  });

  it("renders CategoryIcon instead of raw cat.icon text and wires full CRUD, integrity scan, filters, and realtime sync", () => {
    assert.doesNotMatch(pageSource, /\{cat\.icon\s*\|\|/);
    assert.match(pageSource, /<CategoryIcon/);
    assert.match(pageSource, /updateStickerCategory/);
    assert.match(pageSource, /deleteStickerCategory/);
    assert.match(pageSource, /scanStickerIntegrity/);
    assert.match(pageSource, /deleteStickerPack/);
    assert.match(pageSource, /sticker:pack:updated/);
    assert.match(pageSource, /sticker:category:updated/);
    assert.match(pageSource, /sticker:integrity:scanned/);
    assert.match(apiSource, /\/stickers\/admin\/categories/);
    assert.match(apiSource, /\/stickers\/admin\/integrity\/scan/);
  });
});
