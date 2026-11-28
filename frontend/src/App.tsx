import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { MainLayout } from "./layouts/MainLayout";
import { LoginPage } from "./pages/auth/LoginPage";
import { RegisterPage } from "./pages/auth/RegisterPage";
import { VerifyEmailPage } from "./pages/auth/VerifyEmailPage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/auth/ResetPasswordPage";
import { TeamPermissionsPage } from "./pages/manage/TeamPermissionsPage";
import { InvitationsPage } from "./pages/manage/InvitationsPage";
import { AcceptInvitationPage } from "./pages/public/AcceptInvitationPage";
import { ExploreEventsPage } from "./pages/ExploreEventsPage";
import { EventDetailPage } from "./pages/EventDetailPage";
import { CreateEventPage } from "./pages/manage/CreateEventPage";
import { MyEventsPage } from "./pages/MyEventsPage";
import { CheckinPage } from "./pages/manage/CheckinPage";
import { AuditLogPage } from "./pages/manage/AuditLogPage";
import { AnalyticsPage } from "./pages/manage/AnalyticsPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { HomeDashboardPage } from "./pages/HomeDashboardPage";
import { ProfileSettingsPage } from "./pages/ProfileSettingsPage";
import { OrganizerDashboardPage } from "./pages/manage/OrganizerDashboardPage";
import { CommunitySettingsPage } from "./pages/manage/CommunitySettingsPage";
import { ParticipantsPage } from "./pages/manage/ParticipantsPage";
import { EditEventPage } from "./pages/manage/EditEventPage";

// Placeholder tạm cho các module tiếp theo
const PlaceholderPage: React.FC<{ title: string }> = ({ title }) => (
  <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6">
    <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
    <p className="text-sm text-[#64748B] mt-1">Module đang được xây dựng.</p>
  </div>
);

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Auth Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/403" element={<PlaceholderPage title="403 — Không có quyền truy cập" />} />
          <Route path="/invite" element={<AcceptInvitationPage />} />

          {/* Protected Website Layout */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <MainLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<HomeDashboardPage />} />
            <Route path="explore" element={<ExploreEventsPage />} />
            <Route path="my-events" element={<MyEventsPage />} />
            <Route path="events/:eventId" element={<EventDetailPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="profile" element={<ProfileSettingsPage />} />

            {/* Management Routes */}
            <Route path="manage/dashboard" element={<OrganizerDashboardPage />} />
            <Route path="manage/events/create" element={<CreateEventPage />} />
            <Route path="manage/events/:id/edit" element={<EditEventPage />} />
            <Route path="manage/checkin" element={<CheckinPage />} />
            <Route path="manage/team" element={<TeamPermissionsPage />} />
            <Route path="manage/invitations" element={<InvitationsPage />} />
            <Route path="manage/activity" element={<AuditLogPage />} />
            <Route path="manage/analytics" element={<AnalyticsPage />} />
            <Route path="manage/participants" element={<ParticipantsPage />} />
            <Route path="manage/settings" element={<CommunitySettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}