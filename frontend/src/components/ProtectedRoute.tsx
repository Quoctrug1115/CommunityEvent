import React from "react";
import { Navigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import type { RoleCode } from "../types/auth";

interface Props {
  children: React.ReactNode;
  allowedRoles?: RoleCode[];
  requireSuperAdmin?: boolean;
}

export const ProtectedRoute: React.FC<Props> = ({ children, allowedRoles, requireSuperAdmin }) => {
  const { user, loading, hasRoleInCommunity } = useAuth();
  const { communityId } = useParams<{ communityId: string }>();

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-[#64748B]">Đang kiểm tra phiên...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (requireSuperAdmin && !user.is_super_admin) {
    return <Navigate to="/403" replace />;
  }
  if (allowedRoles && communityId && !hasRoleInCommunity(communityId, allowedRoles)) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
};