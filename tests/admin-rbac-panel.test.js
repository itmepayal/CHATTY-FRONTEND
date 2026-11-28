import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

import {
  ALL_REGISTERED_PERMISSIONS,
  PERMISSION_METADATA,
} from "../../server/src/modules/admin/rbac/permissions.registry.js";
import { ADMIN_ROLES, ROLE_METADATA } from "../../server/src/modules/admin/rbac/roles.registry.js";
import { ROLE_PERMISSIONS_MATRIX } from "../../server/src/modules/admin/rbac/role-permissions.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalogTsPath = path.resolve(__dirname, "../src/admin/utils/rbacCatalog.ts");
const catalogSource = fs.readFileSync(catalogTsPath, "utf8");
const { code: compiledCatalogJs } = transformSync(catalogSource, {
  loader: "ts",
  format: "esm",
});
const catalogUrl = `data:text/javascript;base64,${Buffer.from(compiledCatalogJs).toString("base64")}`;
const rbacCatalog = await import(catalogUrl);

describe("CHATTY Enterprise RBAC Permission Panel Verification", () => {
  it("matches every registered backend permission 1:1 with zero omissions or invented entries", () => {
    const clientKeys = Object.keys(rbacCatalog.PERMISSION_CATALOG);
    assert.equal(clientKeys.length, ALL_REGISTERED_PERMISSIONS.length);

    for (const permId of ALL_REGISTERED_PERMISSIONS) {
      const entry = rbacCatalog.PERMISSION_CATALOG[permId];
      const serverDef = PERMISSION_METADATA[permId];
      assert.ok(entry, `Missing permission in PERMISSION_CATALOG: ${permId}`);
      assert.equal(entry.id, serverDef.id);
      assert.equal(entry.name, serverDef.name);
      assert.equal(entry.description, serverDef.description);
      assert.equal(entry.module, serverDef.module);
      assert.equal(entry.risk, serverDef.risk);
      assert.equal(entry.accessType, serverDef.accessType);
    }

    for (const clientKey of clientKeys) {
      assert.ok(
        ALL_REGISTERED_PERMISSIONS.includes(clientKey),
        `Invented permission in PERMISSION_CATALOG: ${clientKey}`,
      );
    }
  });

  it("matches all 8 backend roles and exclusive flags", () => {
    for (const roleId of ADMIN_ROLES) {
      const roleMeta = rbacCatalog.getRoleMeta(roleId);
      assert.equal(roleMeta.label, ROLE_METADATA[roleId].label);
      assert.equal(roleMeta.exclusive, ROLE_METADATA[roleId].exclusive);
    }
  });

  it("groups Super Admin permissions into all 11 categories with zero duplicates", () => {
    const groups = rbacCatalog.groupEffectivePermissions(ALL_REGISTERED_PERMISSIONS);
    assert.equal(groups.length, 11);

    const seen = [];
    for (const g of groups) {
      for (const p of g.permissions) seen.push(p.id);
    }
    assert.equal(seen.length, ALL_REGISTERED_PERMISSIONS.length);
    assert.equal(new Set(seen).size, ALL_REGISTERED_PERMISSIONS.length);
  });

  it("handles generic admin, single-role, and multi-role + explicit denial scenarios accurately", () => {
    // 1. Generic base admin (0 default permissions)
    const emptyGroups = rbacCatalog.groupEffectivePermissions(ROLE_PERMISSIONS_MATRIX.admin);
    assert.equal(emptyGroups.length, 0);

    // 2. Single-role moderator
    const modGroups = rbacCatalog.groupEffectivePermissions(ROLE_PERMISSIONS_MATRIX.moderator);
    const modCategories = modGroups.map((g) => g.category);
    assert.deepEqual(modCategories, ["Dashboard", "Groups", "Moderation"]);

    // 3. Multi-role union (user_admin + moderator + analytics_viewer) with duplicate elimination + explicit denial
    const union = Array.from(
      new Set([
        ...ROLE_PERMISSIONS_MATRIX.user_admin,
        ...ROLE_PERMISSIONS_MATRIX.moderator,
        ...ROLE_PERMISSIONS_MATRIX.analytics_viewer,
      ]),
    );
    const denied = "users.ban";
    const effective = union.filter((p) => p !== denied);
    const multiGroups = rbacCatalog.groupEffectivePermissions(effective);

    const flat = multiGroups.flatMap((g) => g.permissions.map((p) => p.id));
    assert.equal(flat.length, effective.length);
    assert.equal(flat.includes("users.ban"), false);
    assert.equal(flat.filter((p) => p === "dashboard.read").length, 1);

    // 4. Source classification distinguishes role-granted vs explicit grants
    const roleSet = new Set(union);
    const sources = rbacCatalog.classifyPermissionSources(
      [...effective, "badges.manage"],
      roleSet,
      ["badges.manage"],
    );
    assert.equal(sources["users.read"], "role");
    assert.equal(sources["badges.manage"], "explicit_grant");
  });

  it("supports permission search by ID, readable label, and category", () => {
    const byId = rbacCatalog.groupEffectivePermissions(ALL_REGISTERED_PERMISSIONS, "users.read");
    assert.equal(byId.length, 1);
    assert.equal(byId[0].permissions[0].id, "users.read");

    const byName = rbacCatalog.groupEffectivePermissions(ALL_REGISTERED_PERMISSIONS, "Ban Users");
    assert.equal(byName.length, 1);
    assert.equal(byName[0].permissions[0].id, "users.ban");

    const byCategory = rbacCatalog.groupEffectivePermissions(ALL_REGISTERED_PERMISSIONS, "Security");
    assert.ok(byCategory.some((g) => g.category === "Audit & Security"));

    const byAi = rbacCatalog.groupEffectivePermissions(ALL_REGISTERED_PERMISSIONS, "AI Quotas");
    assert.equal(byAi[0].category, "AI Operations");
    assert.equal(byAi[0].permissions.length, 2);

    const noMatch = rbacCatalog.groupEffectivePermissions(ALL_REGISTERED_PERMISSIONS, "nonexistent-perm-xyz");
    assert.equal(noMatch.length, 0);
  });
});
