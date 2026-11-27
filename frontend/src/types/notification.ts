export type NotificationCategory =
  | "events"
  | "registrations"
  | "team_invitations"
  | "tasks"
  | "security";

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  notification_type: string;
  title: string;
  description: string;
  related_entity_type?: string | null;
  related_entity_id?: string | null;
  action_route?: string | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface NotificationPreferences {
  channel_in_app: boolean;
  channel_push: boolean;
  channel_email: boolean;
  pref_event_reminders: boolean;
  pref_registration_updates: boolean;
  pref_invitations: boolean;
  pref_volunteer_tasks: boolean;
  pref_announcements: boolean;
}