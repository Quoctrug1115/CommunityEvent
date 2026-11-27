import type { RoleCode } from "./auth";

export type InvitationDelivery = "email" | "share_link" | "qr_code";
export type InvitationStatus = "pending" | "accepted" | "expired" | "revoked";

export interface InvitationItem {
  id: string;
  community_id?: string | null;
  event_id?: string | null;
  event_title?: string | null;
  recipient_email?: string | null;
  role_code: RoleCode;
  role_name: string;
  delivery_method: InvitationDelivery;
  status: InvitationStatus;
  max_uses: number;
  use_count: number;
  message?: string | null;
  expires_at?: string | null;
  created_at: string;
}