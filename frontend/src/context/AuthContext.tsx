import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "../api/axiosClient";
import type { AuthResponse, CommunityMembership, RoleCode, UserPublic } from "../types/auth";

interface AuthContextValue {
  user: UserPublic | null;
  memberships: CommunityMembership[];
  loading: boolean;
  login: (identifier: string, password: string, rememberMe: boolean) => Promise<void>;
  register: (fullName: string, email: string, password: string, agreeTerms: boolean) => Promise<string>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  hasRoleInCommunity: (communityId: string, allowedRoles: RoleCode[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [memberships, setMemberships] = useState<CommunityMembership[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchMe = async () => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get("/auth/me");
      setUser(data.user);
      setMemberships(data.memberships || []);
    } catch {
      setUser(null);
      setMemberships([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMe();
  }, []);

  const login = async (identifier: string, password: string, rememberMe: boolean) => {
    const { data } = await api.post<AuthResponse>("/auth/login", {
      identifier,
      password,
      remember_me: rememberMe,
      platform: "web",
    });
    localStorage.setItem("access_token", data.access_token);
    localStorage.setItem("refresh_token", data.refresh_token);
    await fetchMe();
  };

  const register = async (fullName: string, email: string, password: string, agreeTerms: boolean) => {
    const { data } = await api.post("/auth/register", {
      full_name: fullName,
      email,
      password,
      agree_terms: agreeTerms,
    });
    return data.message as string;
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem("refresh_token");
    if (refreshToken) {
      await api.post("/auth/logout", { refresh_token: refreshToken }).catch(() => {});
    }
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    setUser(null);
    setMemberships([]);
  };

  const hasRoleInCommunity = (communityId: string, allowedRoles: RoleCode[]) => {
    if (!user) return false;
    if (user.is_super_admin) return true;
    const m = memberships.find((item) => item.community_id === communityId);
    return m ? allowedRoles.includes(m.role_code) : false;
  };

  return (
    <AuthContext.Provider
      value={{ user, memberships, loading, login, register, logout, refreshAuth: fetchMe, hasRoleInCommunity }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth phải dùng bên trong AuthProvider");
  return ctx;
};