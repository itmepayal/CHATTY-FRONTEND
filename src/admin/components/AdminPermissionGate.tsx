import React from "react";
import { useAdminPermission } from "../hooks/useAdminPermission";

interface AdminPermissionGateProps {
  permission?: string | string[];
  requireSuperAdmin?: boolean;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export const AdminPermissionGate: React.FC<AdminPermissionGateProps> = ({
  permission,
  requireSuperAdmin = false,
  fallback = null,
  children,
}) => {
  const { hasPermission, isSuperAdmin } = useAdminPermission();

  if (requireSuperAdmin && !isSuperAdmin) {
    return <>{fallback}</>;
  }
  if (permission && !hasPermission(permission)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
};
