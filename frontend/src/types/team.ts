import type { RoleCode } from "./auth";

export type MembershipStatus = "pending" | "active" | "suspended" | "removed";

export interface MemberItem {
  membership_id: string;
  user_id: string;
  full_name: string;
  email: string;
  avatar_url?: string | null;
  role_code: RoleCode;
  role_name: string;
  status: MembershipStatus;
  assigned_events_count: number;
  custom_overrides_count: number;
  joined_at: string;
  last_active_at?: string | null;
}

export interface PermissionStateItem {
  permission_id: string;
  code: string;
  category: "event" | "participant" | "checkin" | "community" | "analytics";
  name: string;
  description?: string | null;
  role_inherited: boolean;
  custom_override: boolean | null;
  effective: boolean;
}