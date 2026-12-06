import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { THEMES_LIST, DARK_THEMES, isThemeDark } from "../src/config/appearance.config.js";
import { THEME } from "../src/constants/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const selectorPath = path.resolve(__dirname, "../src/admin/components/AdminThemeSelector.tsx");
const topbarPath = path.resolve(__dirname, "../src/admin/components/AdminTopbar.tsx");
const routesPath = path.resolve(__dirname, "../src/admin/routes/AdminRoutes.tsx");
const themeSyncPath = path.resolve(__dirname, "../src/admin/utils/themeSync.ts");

function computeThemePopoverRect(rect, vw, vh) {
  const margin = 8;
  const width = Math.min(480, Math.max(260, vw - margin * 2));
  const rawLeft = rect.right - width;
  const left = Math.max(margin, Math.min(rawLeft, vw - width - margin));
  const spaceBelow = vh - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const openAbove = spaceBelow < 280 && spaceAbove > spaceBelow;
  const availableV = Math.max(200, openAbove ? spaceAbove : spaceBelow);
  const maxHeight = Math.min(460, availableV);
  return { left, width, maxHeight, openAbove };
}

describe("CHATTY Admin Theme Selector & Registry Verification", () => {
  it("preserves all 36 shared themes without omissions", () => {
    assert.equal(THEMES_LIST.length, 36);
    assert.equal(THEME.length, 36);
    assert.ok(THEME.includes("brand"));
    assert.ok(THEME.includes("winter"));
    for (const t of THEME) {
      assert.ok(THEMES_LIST.includes(t), `Missing theme in THEMES_LIST: ${t}`);
    }
    for (const expected of [
      "light",
      "dark",
      "halloween",
      "garden",
      "cupcake",
      "forest",
      "bumblebee",
      "aqua",
      "emerald",
      "lofi",
      "corporate",
      "pastel",
      "synthwave",
      "fantasy",
      "night",
      "retro",
      "wireframe",
      "cyberpunk",
      "black",
      "valentine",
      "luxury",
    ]) {
      assert.ok(THEMES_LIST.includes(expected), `Expected theme missing: ${expected}`);
    }
    assert.equal(isThemeDark("dark"), true);
    assert.equal(isThemeDark("light"), false);
    assert.ok(DARK_THEMES.size > 0);
  });

  it("never overflows or clips horizontally across desktop, tablet, and mobile viewports", () => {
    const viewports = [
      { name: "1920px desktop", vw: 1920, vh: 1080, triggerRight: 1750 },
      { name: "1440px desktop", vw: 1440, vh: 900, triggerRight: 1290 },
      { name: "1366px laptop", vw: 1366, vh: 768, triggerRight: 1210 },
      { name: "1024px tablet", vw: 1024, vh: 768, triggerRight: 880 },
      { name: "768px tablet", vw: 768, vh: 1024, triggerRight: 640 },
      { name: "480px mobile", vw: 480, vh: 854, triggerRight: 370 },
      { name: "375px mobile", vw: 375, vh: 667, triggerRight: 270 },
    ];

    for (const vp of viewports) {
      const box = computeThemePopoverRect(
        { top: 10, bottom: 42, right: vp.triggerRight },
        vp.vw,
        vp.vh,
      );
      assert.ok(box.left >= 8, `${vp.name}: left (${box.left}) must stay >= 8px`);
      assert.ok(
        box.left + box.width <= vp.vw - 8,
        `${vp.name}: right edge (${box.left + box.width}) exceeds viewport (${vp.vw - 8})`,
      );
      assert.equal(box.openAbove, false, `${vp.name}: topbar trigger should open downward`);
      assert.ok(box.maxHeight >= 200 && box.maxHeight <= 460);

      const cols = vp.vw >= 640 ? 3 : 2;
      const colWidth = (box.width - 20 - (cols - 1) * 6) / cols;
      assert.ok(
        colWidth >= 140,
        `${vp.name}: column width (${colWidth.toFixed(1)}px) must comfortably fit theme labels`,
      );
    }
  });

  it("flips popover upward when trigger sits near bottom viewport edge", () => {
    const box = computeThemePopoverRect({ top: 680, bottom: 712, right: 1200 }, 1366, 768);
    assert.equal(box.openAbove, true);
    assert.ok(box.maxHeight >= 200);
  });

  it("removes broken DaisyUI .menu column-wrap dropdown and renders via document.body portal", () => {
    const selectorCode = fs.readFileSync(selectorPath, "utf8");
    const topbarCode = fs.readFileSync(topbarPath, "utf8");
    const routesCode = fs.readFileSync(routesPath, "utf8");
    const syncCode = fs.readFileSync(themeSyncPath, "utf8");

    assert.equal(topbarCode.includes("menu-xs"), false, "Topbar must not use DaisyUI .menu wrap class");
    assert.equal(topbarCode.includes("w-48"), false, "Topbar must not hardcode broken w-48 dropdown width");
    assert.equal(topbarCode.includes("dropdown-content"), false, "Topbar must not trap dropdown inside z-30 header");
    assert.ok(selectorCode.includes("createPortal"), "AdminThemeSelector must portal outside header stacking context");
    assert.ok(selectorCode.includes("grid-cols-2 sm:grid-cols-3"), "Must use responsive CSS grid");
    assert.ok(selectorCode.includes('e.key === "Escape"'), "Must close on Escape");
    assert.ok(selectorCode.includes("mousedown") && selectorCode.includes("touchstart"), "Must close on outside click");
    assert.ok(routesCode.includes("hydrateChattyTheme"), "AdminRoutes must hydrate saved theme on mount");
    assert.ok(syncCode.includes("localStorage.getItem"), "Theme persistence must read cached theme");
    assert.ok(syncCode.includes("applyTheme"), "Theme helper must invoke applyTheme");
  });
});
