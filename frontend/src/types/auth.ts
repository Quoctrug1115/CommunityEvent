export type RoleCode =
  | "super_admin"
  | "community_admin"
  | "event_organizer"
  | "volunteer"
  | "member"
  | "guest";

export interface UserPublic {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  status: "pending_verification" | "active" | "suspended" | "disabled" | "deleted";
  is_super_admin: boolean;
}

export interface CommunityMembership {
  community_id: string;
  community_name: string;
  role_code: RoleCode;
  role_name: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: "Bearer";
  user: UserPublic;
}