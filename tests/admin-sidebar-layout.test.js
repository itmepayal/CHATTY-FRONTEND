import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const layoutPath = path.resolve(__dirname, "../src/admin/layouts/AdminLayout.tsx");
const sidebarPath = path.resolve(__dirname, "../src/admin/components/AdminSidebar.tsx");
const cssPath = path.resolve(__dirname, "../src/admin/styles/admin.css");
const navPath = path.resolve(__dirname, "../src/admin/config/adminNav.tsx");

describe("CHATTY Admin Sidebar Layout & Scroll Architecture", () => {
  it("defines 100dvh viewport shell with 100vh fallback in admin.css", () => {
    const css = fs.readFileSync(cssPath, "utf8");
    assert.ok(css.includes(".admin-shell-viewport"));
    assert.ok(css.includes("height: 100vh;"));
    assert.ok(css.includes("height: 100dvh;"));
  });

  it("locks AdminLayout to viewport shell with an independent scrollable main area", () => {
    const layout = fs.readFileSync(layoutPath, "utf8");
    assert.ok(layout.includes("admin-shell-viewport"));
    assert.ok(layout.includes("overflow-hidden flex"));
    assert.ok(layout.includes("flex-1 min-h-0 overflow-y-auto overflow-x-hidden"));
  });

  it("uses fixed 3-tier vertical flex structure in AdminSidebar without broken sticky+overflow-hidden", () => {
    const sidebar = fs.readFileSync(sidebarPath, "utf8");
    assert.equal(sidebar.includes("sticky top-0"), false, "Must not use sticky inside overflow-hidden");
    assert.ok(sidebar.includes("flex-none h-14"), "Sidebar header must be flex-none");
    assert.ok(
      sidebar.includes("flex-1 min-h-0 overflow-y-auto overflow-x-hidden"),
      "Sidebar nav must use flex-1 min-h-0 overflow-y-auto",
    );
    assert.ok(sidebar.includes("flex-none p-2.5 border-t"), "Sidebar footer must be flex-none");
  });

  it("places Overview and Dashboard first in navigation config", () => {
    const nav = fs.readFileSync(navPath, "utf8");
    const overviewIdx = nav.indexOf('section: "Overview"');
    const dashboardIdx = nav.indexOf('to: "/admin/dashboard"');
    const systemIdx = nav.indexOf('section: "System & Governance"');
    assert.ok(overviewIdx > -1 && dashboardIdx > overviewIdx);
    assert.ok(systemIdx > dashboardIdx);
  });
});
