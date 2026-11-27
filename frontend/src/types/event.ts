export type EventFormat = "in_person" | "online" | "hybrid";
export type EventVisibility = "public" | "community_only" | "private_invite_only";
export type EventStatus = "draft" | "published" | "postponed" | "in_progress" | "completed" | "cancelled";

export interface EventCategory {
  id: string;
  name: string;
  slug: string;
  icon_name?: string | null;
}

export interface EventCardItem {
  id: string;
  community_id: string;
  community_name: string;
  category_id?: string | null;
  category_name?: string | null;
  title: string;
  short_description?: string | null;
  cover_image_url?: string | null;
  format: EventFormat;
  venue_name?: string | null;
  start_time: string;
  end_time: string;
  capacity?: number | null;
  registered_count: number;
  status: EventStatus;
  is_featured: boolean;
  is_saved: boolean;
}

export interface EventAgendaItem {
  id: string;
  title: string;
  description?: string | null;
  start_time: string;
  end_time: string;
  location_or_room?: string | null;
}

export interface EventSpeaker {
  id: string;
  name: string;
  role_title?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
}