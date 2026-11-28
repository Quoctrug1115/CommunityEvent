-- Active: 1795794006433@@127.0.0.1@5433@evenhub_db
-- ============================================================================
-- EVENTHUB - MULTI-USER COMMUNITY EVENT MANAGEMENT SYSTEM
-- PostgreSQL Database Schema (Compatible with PostgreSQL 14+)
-- Covers all 14 Functional Modules, 6-Role RBAC, Event-Scoped Permissions,
-- Digital Tickets & QR Check-in, Invitations, Audit Logs, Notifications & Analytics
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "citext";

-- ============================================================================
-- 0. ENUM TYPES
-- ============================================================================

CREATE TYPE user_status_enum AS ENUM (
    'pending_verification', 'active', 'suspended', 'disabled', 'deleted'
);

CREATE TYPE auth_token_type_enum AS ENUM (
    'email_verification', 'password_reset'
);

CREATE TYPE theme_mode_enum AS ENUM (
    'light', 'dark', 'system'
);

CREATE TYPE community_status_enum AS ENUM (
    'active', 'archived', 'suspended'
);

CREATE TYPE membership_status_enum AS ENUM (
    'pending', 'active', 'suspended', 'removed'
);

CREATE TYPE role_code_enum AS ENUM (
    'super_admin', 'community_admin', 'event_organizer', 'volunteer', 'member', 'guest'
);

CREATE TYPE permission_category_enum AS ENUM (
    'event', 'participant', 'checkin', 'community', 'analytics'
);

CREATE TYPE event_format_enum AS ENUM (
    'in_person', 'online', 'hybrid'
);

CREATE TYPE event_visibility_enum AS ENUM (
    'public', 'community_only', 'private_invite_only'
);

CREATE TYPE event_status_enum AS ENUM (
    'draft', 'published', 'postponed', 'in_progress', 'completed', 'cancelled'
);

CREATE TYPE question_field_type_enum AS ENUM (
    'text', 'textarea', 'select', 'multiselect', 'checkbox', 'phone', 'email'
);

CREATE TYPE event_team_role_enum AS ENUM (
    'co_organizer', 'volunteer', 'checkin_staff'
);

CREATE TYPE registration_status_enum AS ENUM (
    'pending_approval', 'confirmed', 'waitlisted', 'rejected', 'cancelled'
);

CREATE TYPE ticket_status_enum AS ENUM (
    'valid', 'checked_in', 'cancelled', 'invalid', 'expired'
);

CREATE TYPE volunteer_task_status_enum AS ENUM (
    'todo', 'in_progress', 'completed', 'cancelled'
);

CREATE TYPE checkin_method_enum AS ENUM (
    'qr_scan', 'manual_lookup'
);

CREATE TYPE checkin_validation_result_enum AS ENUM (
    'success', 'already_checked_in', 'invalid_ticket', 'cancelled_ticket', 'wrong_event', 'expired_ticket'
);

CREATE TYPE invitation_delivery_enum AS ENUM (
    'email', 'share_link', 'qr_code'
);

CREATE TYPE invitation_status_enum AS ENUM (
    'pending', 'accepted', 'expired', 'revoked'
);

CREATE TYPE audit_category_enum AS ENUM (
    'auth', 'event', 'registration', 'checkin', 'team', 'permission', 'invitation', 'community', 'system', 'security'
);

CREATE TYPE audit_result_enum AS ENUM (
    'success', 'failure', 'access_denied'
);

CREATE TYPE notification_category_enum AS ENUM (
    'events', 'registrations', 'team_invitations', 'tasks', 'security'
);

CREATE TYPE notification_channel_enum AS ENUM (
    'in_app', 'push', 'email'
);

CREATE TYPE delivery_status_enum AS ENUM (
    'pending', 'sent', 'delivered', 'failed', 'permission_denied'
);

CREATE TYPE export_type_enum AS ENUM (
    'participants', 'audit_logs', 'analytics_report'
);

CREATE TYPE export_format_enum AS ENUM (
    'csv', 'xlsx', 'pdf'
);

CREATE TYPE job_status_enum AS ENUM (
    'pending', 'processing', 'completed', 'failed'
);

-- ============================================================================
-- UTILITY TRIGGER FUNCTION FOR updated_at
-- ============================================================================

CREATE OR REPLACE FUNCTION trigger_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- MODULE 1 & 14: AUTHENTICATION, USER PROFILES & APPLICATION SETTINGS
-- ============================================================================

CREATE TABLE users (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email               CITEXT NOT NULL UNIQUE,
    username            CITEXT UNIQUE,
    password_hash       TEXT NOT NULL,
    full_name           VARCHAR(150) NOT NULL,
    avatar_url          TEXT,
    phone_number        VARCHAR(30),
    bio                 TEXT,
    location            VARCHAR(150),
    status              user_status_enum NOT NULL DEFAULT 'pending_verification',
    is_super_admin      BOOLEAN NOT NULL DEFAULT FALSE,
    email_verified_at   TIMESTAMPTZ,
    last_active_at      TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ
);

CREATE TABLE user_sessions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash  TEXT NOT NULL UNIQUE,
    device_name         VARCHAR(150),
    platform            VARCHAR(30), -- ios, android, web
    ip_address          INET,
    remember_me         BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at          TIMESTAMPTZ NOT NULL,
    revoked_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE auth_tokens (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash          TEXT NOT NULL UNIQUE,
    token_type          auth_token_type_enum NOT NULL,
    expires_at          TIMESTAMPTZ NOT NULL,
    used_at             TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_settings (
    user_id                     UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme                       theme_mode_enum NOT NULL DEFAULT 'system',
    language                    VARCHAR(15) NOT NULL DEFAULT 'en',
    timezone                    VARCHAR(64) NOT NULL DEFAULT 'UTC',
    privacy_show_profile        BOOLEAN NOT NULL DEFAULT TRUE,
    privacy_show_attendance     BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notification_preferences (
    user_id                     UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    channel_in_app              BOOLEAN NOT NULL DEFAULT TRUE,
    channel_push                BOOLEAN NOT NULL DEFAULT TRUE,
    channel_email               BOOLEAN NOT NULL DEFAULT TRUE,
    pref_event_reminders        BOOLEAN NOT NULL DEFAULT TRUE,
    pref_registration_updates   BOOLEAN NOT NULL DEFAULT TRUE,
    pref_invitations            BOOLEAN NOT NULL DEFAULT TRUE,
    pref_volunteer_tasks        BOOLEAN NOT NULL DEFAULT TRUE,
    pref_announcements          BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MODULE 3 & 9: COMMUNITIES, ROLES, PERMISSIONS & RBAC
-- ============================================================================

CREATE TABLE roles (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                role_code_enum NOT NULL UNIQUE,
    name                VARCHAR(80) NOT NULL,
    description         TEXT,
    hierarchy_level     SMALLINT NOT NULL, -- 100=SuperAdmin, 80=CommunityAdmin, 60=Organizer, 40=Volunteer, 20=Member, 10=Guest
    is_system_role      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE permissions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                VARCHAR(100) NOT NULL UNIQUE,
    category            permission_category_enum NOT NULL,
    name                VARCHAR(120) NOT NULL,
    description         TEXT
);

CREATE TABLE role_permissions (
    role_id             UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id       UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE communities (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                    VARCHAR(160) NOT NULL,
    slug                    CITEXT NOT NULL UNIQUE,
    description             TEXT,
    rules                   TEXT,
    cover_image_url         TEXT,
    logo_url                TEXT,
    location                VARCHAR(150),
    is_public               BOOLEAN NOT NULL DEFAULT TRUE,
    requires_join_approval  BOOLEAN NOT NULL DEFAULT FALSE,
    status                  community_status_enum NOT NULL DEFAULT 'active',
    created_by              UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE community_announcements (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    community_id        UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    author_id           UUID REFERENCES users(id) ON DELETE SET NULL,
    title               VARCHAR(200) NOT NULL,
    content             TEXT NOT NULL,
    is_pinned           BOOLEAN NOT NULL DEFAULT FALSE,
    published_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE community_memberships (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    community_id        UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id             UUID NOT NULL REFERENCES roles(id),
    status              membership_status_enum NOT NULL DEFAULT 'active',
    joined_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    suspended_at        TIMESTAMPTZ,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (community_id, user_id)
);

-- Custom permission overrides at the community membership level
CREATE TABLE membership_permission_overrides (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    membership_id       UUID NOT NULL REFERENCES community_memberships(id) ON DELETE CASCADE,
    permission_id       UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    is_granted          BOOLEAN NOT NULL, -- TRUE = grant override, FALSE = revoke override
    granted_by          UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (membership_id, permission_id)
);

-- ============================================================================
-- MODULE 2, 3, 4 & 6: EVENTS, DISCOVERY, AGENDA, SPEAKERS & EVENT TEAM
-- ============================================================================

CREATE TABLE event_categories (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                VARCHAR(80) NOT NULL UNIQUE,
    slug                CITEXT NOT NULL UNIQUE,
    icon_name           VARCHAR(60),
    display_order       SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE events (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    community_id                UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    category_id                 UUID REFERENCES event_categories(id) ON DELETE SET NULL,
    organizer_id                UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    title                       VARCHAR(220) NOT NULL,
    slug                        CITEXT NOT NULL,
    short_description           VARCHAR(400),
    full_description            TEXT,
    cover_image_url             TEXT,
    format                      event_format_enum NOT NULL DEFAULT 'in_person',
    venue_name                  VARCHAR(200),
    venue_address               TEXT,
    latitude                    DECIMAL(9, 6),
    longitude                   DECIMAL(9, 6),
    online_meeting_url          TEXT,
    online_meeting_info         TEXT,
    start_time                  TIMESTAMPTZ NOT NULL,
    end_time                    TIMESTAMPTZ NOT NULL,
    timezone                    VARCHAR(64) NOT NULL DEFAULT 'UTC',
    capacity                    INTEGER CHECK (capacity IS NULL OR capacity > 0),
    registration_open_at        TIMESTAMPTZ,
    registration_close_at       TIMESTAMPTZ,
    requires_approval           BOOLEAN NOT NULL DEFAULT FALSE,
    waitlist_enabled            BOOLEAN NOT NULL DEFAULT FALSE,
    participation_requirements  TEXT,
    cancellation_policy         TEXT,
    visibility                  event_visibility_enum NOT NULL DEFAULT 'public',
    status                      event_status_enum NOT NULL DEFAULT 'draft',
    is_featured                 BOOLEAN NOT NULL DEFAULT FALSE,
    published_at                TIMESTAMPTZ,
    cancelled_at                TIMESTAMPTZ,
    cancellation_reason         TEXT,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_event_dates CHECK (end_time > start_time),
    CONSTRAINT chk_reg_dates CHECK (
        registration_open_at IS NULL OR registration_close_at IS NULL OR registration_close_at >= registration_open_at
    ),
    UNIQUE (community_id, slug)
);

CREATE TABLE event_agenda_items (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    title               VARCHAR(200) NOT NULL,
    description         TEXT,
    start_time          TIMESTAMPTZ NOT NULL,
    end_time            TIMESTAMPTZ NOT NULL,
    location_or_room    VARCHAR(150),
    display_order       SMALLINT NOT NULL DEFAULT 0,
    CONSTRAINT chk_agenda_dates CHECK (end_time >= start_time)
);

CREATE TABLE event_speakers (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    agenda_item_id      UUID REFERENCES event_agenda_items(id) ON DELETE SET NULL,
    name                VARCHAR(150) NOT NULL,
    role_title          VARCHAR(150),
    bio                 TEXT,
    avatar_url          TEXT,
    display_order       SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE event_custom_questions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    question_text       TEXT NOT NULL,
    field_type          question_field_type_enum NOT NULL DEFAULT 'text',
    options_json        JSONB, -- For select/multiselect options
    is_required         BOOLEAN NOT NULL DEFAULT FALSE,
    display_order       SMALLINT NOT NULL DEFAULT 0
);

-- Event-specific staff assignments (Co-organizers, Volunteers, Check-in staff)
CREATE TABLE event_team_members (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_type           event_team_role_enum NOT NULL,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_by         UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (event_id, user_id)
);

-- Event-scoped permission overrides (Module 9.5)
CREATE TABLE event_team_permissions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_team_member_id    UUID NOT NULL REFERENCES event_team_members(id) ON DELETE CASCADE,
    permission_id           UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    is_granted              BOOLEAN NOT NULL DEFAULT TRUE,
    granted_by              UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (event_team_member_id, permission_id)
);

-- Discovery & Personalization helpers (Module 2 & 3)
CREATE TABLE saved_events (
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, event_id)
);

CREATE TABLE recently_viewed_events (
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    viewed_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, event_id)
);

CREATE TABLE user_search_history (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    query_text          VARCHAR(200) NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MODULE 4, 5 & 7: REGISTRATIONS, WAITLIST, DIGITAL TICKETS & VOLUNTEER TASKS
-- ============================================================================

CREATE TABLE event_registrations (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    registration_reference  VARCHAR(40) NOT NULL UNIQUE, -- e.g., REG-2026-8492
    event_id                UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attendee_full_name      VARCHAR(150) NOT NULL,
    attendee_email          CITEXT NOT NULL,
    attendee_phone          VARCHAR(30),
    status                  registration_status_enum NOT NULL DEFAULT 'confirmed',
    waitlist_position       INTEGER,
    agreed_to_terms         BOOLEAN NOT NULL DEFAULT TRUE,
    approved_by             UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at             TIMESTAMPTZ,
    rejected_reason         TEXT,
    cancelled_at            TIMESTAMPTZ,
    cancellation_reason     TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate active registrations for the same user & event (allows re-registering if previously cancelled)
CREATE UNIQUE INDEX uq_active_event_registration
    ON event_registrations (event_id, user_id)
    WHERE status NOT IN ('cancelled', 'rejected');

CREATE TABLE registration_answers (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    registration_id     UUID NOT NULL REFERENCES event_registrations(id) ON DELETE CASCADE,
    question_id         UUID NOT NULL REFERENCES event_custom_questions(id) ON DELETE CASCADE,
    answer_text         TEXT,
    answer_json         JSONB,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (registration_id, question_id)
);

CREATE TABLE tickets (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_reference    VARCHAR(40) NOT NULL UNIQUE, -- e.g., EVT-2048
    registration_id     UUID NOT NULL UNIQUE REFERENCES event_registrations(id) ON DELETE CASCADE,
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    qr_token_hash       TEXT NOT NULL UNIQUE, -- Opaque signed/hashed token; never expose raw PII in QR
    status              ticket_status_enum NOT NULL DEFAULT 'valid',
    issued_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    checked_in_at       TIMESTAMPTZ,
    invalidated_at      TIMESTAMPTZ,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE volunteer_tasks (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    assigned_to_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    assigned_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    title               VARCHAR(200) NOT NULL,
    description         TEXT,
    role_label          VARCHAR(100),
    shift_start         TIMESTAMPTZ,
    shift_end           TIMESTAMPTZ,
    status              volunteer_task_status_enum NOT NULL DEFAULT 'todo',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_volunteer_shift CHECK (shift_start IS NULL OR shift_end IS NULL OR shift_end >= shift_start)
);

-- ============================================================================
-- MODULE 8: QR TICKET SCANNING & CHECK-IN RECORDS
-- ============================================================================

CREATE TABLE checkin_records (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id           UUID REFERENCES tickets(id) ON DELETE SET NULL,
    event_id            UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    attendee_user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
    scanned_by_user_id  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    method              checkin_method_enum NOT NULL DEFAULT 'qr_scan',
    validation_result   checkin_validation_result_enum NOT NULL,
    notes               TEXT,
    is_offline_synced   BOOLEAN NOT NULL DEFAULT FALSE,
    scanned_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MODULE 10: INVITATIONS & ACCESS MANAGEMENT
-- ============================================================================

CREATE TABLE invitations (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    community_id        UUID REFERENCES communities(id) ON DELETE CASCADE,
    event_id            UUID REFERENCES events(id) ON DELETE CASCADE,
    invited_by_user_id  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    recipient_email     CITEXT, -- Nullable for shareable links / QR invitations
    assigned_role_id    UUID NOT NULL REFERENCES roles(id),
    delivery_method     invitation_delivery_enum NOT NULL DEFAULT 'email',
    token_hash          TEXT NOT NULL UNIQUE,
    message             TEXT,
    max_uses            INTEGER NOT NULL DEFAULT 1 CHECK (max_uses > 0),
    use_count           INTEGER NOT NULL DEFAULT 0 CHECK (use_count >= 0),
    status              invitation_status_enum NOT NULL DEFAULT 'pending',
    expires_at          TIMESTAMPTZ, -- NULL means no expiration
    accepted_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    accepted_at         TIMESTAMPTZ,
    revoked_by_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
    revoked_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_invitation_scope CHECK (community_id IS NOT NULL OR event_id IS NOT NULL)
);

-- ============================================================================
-- MODULE 11: ACTIVITY LOGS & AUDIT HISTORY (IMMUTABLE AUDIT TRAIL)
-- ============================================================================

CREATE TABLE audit_logs (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    community_id            UUID REFERENCES communities(id) ON DELETE SET NULL,
    event_id                UUID REFERENCES events(id) ON DELETE SET NULL,
    actor_user_id           UUID REFERENCES users(id) ON DELETE SET NULL, -- NULL for System automations
    actor_role_snapshot     VARCHAR(60),
    action_category         audit_category_enum NOT NULL,
    action_type             VARCHAR(100) NOT NULL, -- e.g. 'event.published', 'registration.approved'
    target_resource_type    VARCHAR(80),
    target_resource_id      UUID,
    description             TEXT NOT NULL,
    result_status           audit_result_enum NOT NULL DEFAULT 'success',
    previous_values         JSONB,
    new_values              JSONB,
    metadata                JSONB, -- Non-sensitive contextual metadata only
    ip_address              INET,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MODULE 12: NOTIFICATION CENTER
-- ============================================================================

CREATE TABLE notifications (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category                notification_category_enum NOT NULL,
    notification_type       VARCHAR(80) NOT NULL, -- e.g. 'registration_confirmed', 'event_reminder'
    title                   VARCHAR(200) NOT NULL,
    description             TEXT NOT NULL,
    related_entity_type     VARCHAR(60), -- 'event', 'registration', 'ticket', 'invitation', 'task'
    related_entity_id       UUID,
    action_route            VARCHAR(255),
    is_read                 BOOLEAN NOT NULL DEFAULT FALSE,
    read_at                 TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notification_deliveries (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id     UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    channel             notification_channel_enum NOT NULL,
    status              delivery_status_enum NOT NULL DEFAULT 'pending',
    error_message       TEXT,
    sent_at             TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MODULE 7, 11 & 13: ASYNC DATA EXPORTS (PARTICIPANTS, AUDIT, ANALYTICS)
-- ============================================================================

CREATE TABLE data_export_jobs (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requested_by_user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    community_id            UUID REFERENCES communities(id) ON DELETE SET NULL,
    event_id                UUID REFERENCES events(id) ON DELETE SET NULL,
    export_type             export_type_enum NOT NULL,
    file_format             export_format_enum NOT NULL DEFAULT 'csv',
    filters_json            JSONB,
    status                  job_status_enum NOT NULL DEFAULT 'pending',
    file_url                TEXT,
    error_message           TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at            TIMESTAMPTZ
);

-- ============================================================================
-- MODULE 13: ANALYTICS & REPORTING VIEWS
-- ============================================================================

CREATE OR REPLACE VIEW v_event_performance_summary AS
SELECT
    e.id AS event_id,
    e.community_id,
    e.title,
    e.category_id,
    e.status,
    e.start_time,
    e.end_time,
    e.capacity,
    COUNT(r.id) FILTER (WHERE r.status != 'cancelled') AS total_registrations,
    COUNT(r.id) FILTER (WHERE r.status = 'confirmed') AS confirmed_registrations,
    COUNT(r.id) FILTER (WHERE r.status = 'pending_approval') AS pending_approvals,
    COUNT(r.id) FILTER (WHERE r.status = 'waitlisted') AS waitlist_count,
    COUNT(r.id) FILTER (WHERE r.status = 'cancelled') AS cancelled_registrations,
    COUNT(t.id) FILTER (WHERE t.status = 'checked_in') AS checked_in_count,
    CASE
        WHEN COUNT(r.id) FILTER (WHERE r.status = 'confirmed') > 0
        THEN ROUND(
            (COUNT(t.id) FILTER (WHERE t.status = 'checked_in')::NUMERIC /
             COUNT(r.id) FILTER (WHERE r.status = 'confirmed')::NUMERIC) * 100, 2
        )
        ELSE 0.00
    END AS attendance_rate_pct,
    CASE
        WHEN e.capacity IS NOT NULL AND e.capacity > 0
        THEN ROUND(
            (COUNT(r.id) FILTER (WHERE r.status = 'confirmed')::NUMERIC / e.capacity::NUMERIC) * 100, 2
        )
        ELSE NULL
    END AS capacity_utilization_pct
FROM events e
LEFT JOIN event_registrations r ON r.event_id = e.id
LEFT JOIN tickets t ON t.registration_id = r.id
GROUP BY e.id;

CREATE OR REPLACE VIEW v_community_analytics_summary AS
SELECT
    c.id AS community_id,
    c.name AS community_name,
    COUNT(DISTINCT e.id) AS total_events,
    COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'published') AS published_events,
    COALESCE(SUM(eps.total_registrations), 0) AS total_registrations,
    COALESCE(SUM(eps.confirmed_registrations), 0) AS confirmed_registrations,
    COALESCE(SUM(eps.checked_in_count), 0) AS total_checkins,
    CASE
        WHEN COALESCE(SUM(eps.confirmed_registrations), 0) > 0
        THEN ROUND(
            (COALESCE(SUM(eps.checked_in_count), 0)::NUMERIC /
             COALESCE(SUM(eps.confirmed_registrations), 0)::NUMERIC) * 100, 2
        )
        ELSE 0.00
    END AS overall_attendance_rate_pct
FROM communities c
LEFT JOIN events e ON e.community_id = c.id
LEFT JOIN v_event_performance_summary eps ON eps.event_id = e.id
GROUP BY c.id, c.name;

-- ============================================================================
-- INDEXES FOR PERFORMANCE & SEARCH
-- ============================================================================

-- Users & Sessions
CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX idx_auth_tokens_user_type ON auth_tokens(user_id, token_type);

-- Communities & RBAC
CREATE INDEX idx_community_memberships_user ON community_memberships(user_id, status);
CREATE INDEX idx_community_memberships_community_role ON community_memberships(community_id, role_id, status);
CREATE INDEX idx_community_announcements_comm ON community_announcements(community_id, is_pinned DESC, published_at DESC);

-- Events Discovery & Filtering
CREATE INDEX idx_events_community_status ON events(community_id, status);
CREATE INDEX idx_events_discovery ON events(status, visibility, start_time);
CREATE INDEX idx_events_category ON events(category_id);
CREATE INDEX idx_events_organizer ON events(organizer_id);
CREATE INDEX idx_events_featured ON events(is_featured) WHERE is_featured = TRUE;
CREATE INDEX idx_event_team_user ON event_team_members(user_id, is_active);

-- Registrations & Tickets
CREATE INDEX idx_registrations_event_status ON event_registrations(event_id, status);
CREATE INDEX idx_registrations_user_status ON event_registrations(user_id, status);
CREATE INDEX idx_registrations_waitlist ON event_registrations(event_id, waitlist_position) WHERE status = 'waitlisted';
CREATE INDEX idx_tickets_event_status ON tickets(event_id, status);
CREATE INDEX idx_tickets_user ON tickets(user_id);
CREATE INDEX idx_volunteer_tasks_event_assignee ON volunteer_tasks(event_id, assigned_to_user_id, status);

-- Check-ins & Invitations
CREATE INDEX idx_checkin_records_event_time ON checkin_records(event_id, scanned_at DESC);
CREATE INDEX idx_checkin_records_ticket ON checkin_records(ticket_id);
CREATE INDEX idx_invitations_community_status ON invitations(community_id, status);
CREATE INDEX idx_invitations_event_status ON invitations(event_id, status);
CREATE INDEX idx_invitations_email ON invitations(recipient_email);

-- Audit Logs & Notifications
CREATE INDEX idx_audit_logs_community_time ON audit_logs(community_id, created_at DESC);
CREATE INDEX idx_audit_logs_event_time ON audit_logs(event_id, created_at DESC);
CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_user_id, created_at DESC);
CREATE INDEX idx_audit_logs_category_result ON audit_logs(action_category, result_status);
CREATE INDEX idx_notifications_recipient_unread ON notifications(recipient_user_id, is_read, created_at DESC);
CREATE INDEX idx_notifications_category ON notifications(recipient_user_id, category);

-- ============================================================================
-- APPLY updated_at TRIGGERS
-- ============================================================================

DO $$
DECLARE
    t TEXT;
BEGIN
    FOR t IN
        SELECT unnest(ARRAY[
            'users', 'user_settings', 'notification_preferences',
            'communities', 'community_announcements', 'community_memberships',
            'membership_permission_overrides', 'events', 'event_team_members',
            'event_team_permissions', 'event_registrations', 'tickets', 'volunteer_tasks'
        ])
    LOOP
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();',
            t, t
        );
    END LOOP;
END;
$$;

-- ============================================================================
-- SEED DATA: DEFAULT ROLES, GRANULAR PERMISSIONS & EVENT CATEGORIES
-- ============================================================================

INSERT INTO roles (code, name, description, hierarchy_level) VALUES
    ('super_admin',     'Super Admin',     'Manages the overall platform and global configuration.', 100),
    ('community_admin', 'Community Admin', 'Manages a specific community, members, permissions, and community events.', 80),
    ('event_organizer', 'Event Organizer', 'Creates and manages assigned events.', 60),
    ('volunteer',       'Volunteer',       'Performs assigned tasks and checks in participants.', 40),
    ('member',          'Member',          'Discovers events, registers, and manages personal participation.', 20),
    ('guest',           'Guest',           'Accesses public events or specifically authorized invitations.', 10)
ON CONFLICT (code) DO NOTHING;

INSERT INTO permissions (code, category, name, description) VALUES
    -- Event Permissions
    ('event.create',                'event',       'Create events',                'Create new events within authorized scope'),
    ('event.edit_assigned',         'event',       'Edit assigned events',         'Edit details of assigned events'),
    ('event.publish',               'event',       'Publish events',               'Publish or unpublish events'),
    ('event.postpone_cancel',       'event',       'Postpone or cancel events',    'Postpone or cancel active events'),
    ('event.manage_schedule',       'event',       'Manage schedules and venues',  'Update event agenda, sessions, and venues'),
    -- Participant Permissions
    ('participant.view',            'participant', 'View participant lists',       'View attendee and registration lists'),
    ('participant.approve',         'participant', 'Approve registrations',        'Approve or reject pending registrations'),
    ('participant.manage_waitlist', 'participant', 'Manage waitlists',             'Promote or reorder waitlisted participants'),
    ('participant.announce',        'participant', 'Send event announcements',     'Send updates to registered attendees'),
    ('participant.export',          'participant', 'Export authorized reports',    'Export participant lists'),
    -- Check-in Permissions
    ('checkin.scan',                'checkin',     'Scan tickets',                 'Use QR scanner to validate tickets'),
    ('checkin.confirm',             'checkin',     'Confirm check-in',             'Mark attendees as checked in'),
    ('checkin.search',              'checkin',     'Search attendees',             'Perform manual attendee lookup'),
    ('checkin.correct',             'checkin',     'Correct attendance records',   'Modify or revert check-in records'),
    -- Community Permissions
    ('community.invite',            'community',   'Invite members',               'Create and send member/role invitations'),
    ('community.assign_volunteer',  'community',   'Assign volunteers',            'Assign volunteers and tasks to events'),
    ('community.change_role',       'community',   'Change member roles',          'Update member roles within community'),
    ('community.suspend_member',    'community',   'Suspend or remove members',    'Suspend, reactivate, or remove members'),
    ('community.manage_settings',   'community',   'Manage community settings',    'Configure community profile and policies'),
    -- Analytics Permissions
    ('analytics.view_stats',        'analytics',   'View event statistics',        'Access summary metrics for events'),
    ('analytics.view_attendance',   'analytics',   'View attendance reports',      'Access check-in and attendance rates'),
    ('analytics.view_registration', 'analytics',   'Access registration analytics','View registration trends and distributions'),
    ('analytics.export',            'analytics',   'Export reports',               'Export analytics reports')
ON CONFLICT (code) DO NOTHING;

-- Map default Role -> Permissions according to Module 18 Authorization Matrix
-- Super Admin & Community Admin receive all permissions (enforced by scope on backend)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code IN ('super_admin', 'community_admin')
ON CONFLICT DO NOTHING;

-- Event Organizer default permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
    'event.create', 'event.edit_assigned', 'event.publish', 'event.postpone_cancel', 'event.manage_schedule',
    'participant.view', 'participant.approve', 'participant.manage_waitlist', 'participant.announce', 'participant.export',
    'checkin.scan', 'checkin.confirm', 'checkin.search', 'checkin.correct',
    'community.assign_volunteer',
    'analytics.view_stats', 'analytics.view_attendance', 'analytics.view_registration', 'analytics.export'
)
WHERE r.code = 'event_organizer'
ON CONFLICT DO NOTHING;

-- Volunteer default permissions (scoped to assigned events)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
    'checkin.scan', 'checkin.confirm', 'checkin.search'
)
WHERE r.code = 'volunteer'
ON CONFLICT DO NOTHING;

-- Default Event Categories (Module 2)
INSERT INTO event_categories (name, slug, icon_name, display_order) VALUES
    ('Technology',  'technology',  'cpu',           1),
    ('Education',   'education',   'book-open',     2),
    ('Sports',      'sports',      'activity',      3),
    ('Charity',     'charity',     'heart',         4),
    ('Music',       'music',       'music',         5),
    ('Workshops',   'workshops',   'tool',          6),
    ('Networking',  'networking',  'users',         7),
    ('Culture',     'culture',     'globe',         8),
    ('Other',       'other',       'grid',          9)
ON CONFLICT (slug) DO NOTHING;


UPDATE users
SET status = 'active', email_verified_at = NOW()
WHERE email = 'lqtrung55512000@gmail.com';


CREATE TABLE IF NOT EXISTS event_announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    sender_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    target_audience VARCHAR(32) NOT NULL DEFAULT 'confirmed', -- confirmed | checked_in | all_active
    send_email BOOLEAN NOT NULL DEFAULT TRUE,
    recipient_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_event_announcements_event_id
    ON event_announcements(event_id, created_at DESC);

CREATE TABLE IF NOT EXISTS event_feedbacks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_feedbacks_event_id
    ON event_feedbacks(event_id, created_at DESC);


