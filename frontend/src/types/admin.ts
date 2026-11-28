export interface AuditLogItem {
  id: string;
  actor_name: string;
  actor_role_snapshot?: string | null;
  action_category: string;
  action_type: string;
  description: string;
  result_status: "success" | "failure" | "access_denied";
  event_title?: string | null;
  previous_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  created_at: string;
}

export interface AnalyticsSummary {
  total_events: number;
  published_events: number;
  total_registrations: number;
  confirmed_registrations: number;
  total_checkins: number;
  overall_attendance_rate_pct: number;
  average_rating?: number;
  total_feedbacks?: number;
}

export interface EventPerformanceItem {
  event_id: string;
  title: string;
  status: string;
  start_time: string;
  capacity?: number | null;
  total_registrations: number;
  confirmed_registrations: number;
  pending_approvals: number;
  waitlist_count: number;
  checked_in_count: number;
  attendance_rate_pct: number;
  capacity_utilization_pct?: number | null;
  average_rating?: number;
  feedback_count?: number;
}

export interface CategoryDistributionItem {
  category_name: string;
  event_count: number;
}