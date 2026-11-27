export type RegistrationStatus = "pending_approval" | "confirmed" | "waitlisted" | "rejected" | "cancelled";
export type TicketStatus = "valid" | "checked_in" | "cancelled" | "invalid" | "expired";

export interface MyEventItem {
  registration_id: string;
  registration_reference: string;
  registration_status: RegistrationStatus;
  waitlist_position?: number | null;
  event_id: string;
  event_title: string;
  start_time: string;
  end_time: string;
  venue_name?: string | null;
  format: string;
  ticket_id?: string | null;
  ticket_reference?: string | null;
  ticket_status?: TicketStatus | null;
  qr_payload?: string | null;
  checked_in_at?: string | null;
}