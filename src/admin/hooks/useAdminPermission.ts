import { useCallback } from "react";
import { useAdminStore } from "../stores/useAdminStore";

export const useAdminPermission = () => {
  const adminUser = useAdminStore((s) => s.adminUser);

  const roles = adminUser?.adminRoles?.length
    ? adminUser.adminRoles
    : adminUser?.adminRole
      ? [adminUser.adminRole]
      : [];

  const hasPermission = useCallback(
    (required?: string | string[]) => {
      if (!required) return true;
      if (!adminUser) return false;
      const perms = adminUser.permissions || [];
      if (Array.isArray(required)) {
        return required.some((p) => perms.includes(p));
      }
      return perms.includes(required);
    },
    [adminUser],
  );

  const isSuperAdmin = roles.includes("super_admin");

  return {
    adminUser,
    adminRole: roles[0] || null,
    adminRoles: roles,
    isSuperAdmin,
    permissions: adminUser?.permissions || [],
    hasPermission,
  };
};
