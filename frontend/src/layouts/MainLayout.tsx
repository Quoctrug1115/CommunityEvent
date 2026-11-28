import React, { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Home,
  Compass,
  Ticket,
  Bell,
  User,
  CalendarPlus,
  LayoutDashboard,
  QrCode,
  Users,
  Mail,
  History,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import type { RoleCode } from "../types/auth";
import { Plus } from "lucide-react";
import { CreateCommunityModal } from "../components/CreateCommunityModal";

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  allowedRoles?: RoleCode[]; // Nếu có, chỉ hiển thị cho các role này (hoặc Super Admin)
}

export const MainLayout: React.FC = () => {
  const { user, memberships, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedCommunityId, setSelectedCommunityId] = useState<string>(
    memberships[0]?.community_id || ""
  );

  // Xác định role hiện tại trong cộng đồng đang chọn
  const activeMembership = memberships.find((m) => m.community_id === selectedCommunityId) || memberships[0];
  const currentRole: RoleCode = user?.is_super_admin
    ? "super_admin"
    : activeMembership?.role_code || "member";

  const canAccess = (allowedRoles?: RoleCode[]) => {
    if (!allowedRoles) return true;
    if (user?.is_super_admin) return true;
    return allowedRoles.includes(currentRole);
  };

  const memberLinks: NavItem[] = [
    { to: "/", label: "Trang chủ", icon: <Home className="w-4 h-4" /> },
    { to: "/explore", label: "Khám phá", icon: <Compass className="w-4 h-4" /> },
    { to: "/my-events", label: "Sự kiện của tôi", icon: <Ticket className="w-4 h-4" /> },
    { to: "/notifications", label: "Thông báo", icon: <Bell className="w-4 h-4" /> },
    { to: "/profile", label: "Hồ sơ", icon: <User className="w-4 h-4" /> },
  ];

    const allManagementLinks: NavItem[] = [
    {
      to: "/manage/dashboard",
      label: "Bảng điều khiển",
      icon: <LayoutDashboard className="w-4 h-4" />,
      allowedRoles: ["super_admin", "community_admin", "event_organizer"],
    },
    {
      to: "/manage/events/create",
      label: "Tạo sự kiện",
      icon: <CalendarPlus className="w-4 h-4" />,
      allowedRoles: ["super_admin", "community_admin", "event_organizer"],
    },
    {
      to: "/manage/checkin",
      label: "Quét QR Check-in",
      icon: <QrCode className="w-4 h-4" />,
      allowedRoles: ["super_admin", "community_admin", "event_organizer", "volunteer"],
    },
    {
      to: "/manage/team",
      label: "Thành viên & Quyền",
      icon: <Users className="w-4 h-4" />,
      allowedRoles: ["super_admin", "community_admin"],
    },
    {
      to: "/manage/invitations",
      label: "Lời mời",
      icon: <Mail className="w-4 h-4" />,
      allowedRoles: ["super_admin", "community_admin"],
    },
    {
      to: "/manage/activity",
      label: "Nhật ký hoạt động",
      icon: <History className="w-4 h-4" />,
      allowedRoles: ["super_admin", "community_admin", "event_organizer"],
    },
    {
      to: "/manage/analytics",
      label: "Thống kê & Báo cáo",
      icon: <BarChart3 className="w-4 h-4" />,
      allowedRoles: ["super_admin", "community_admin", "event_organizer"],
    },
    {
      to: "/manage/settings",
      label: "Cài đặt cộng đồng",
      icon: <Settings className="w-4 h-4" />,
      allowedRoles: ["super_admin", "community_admin"],
    },
    {
      to: "/manage/participants",
      label: "Người tham gia",
      icon: <UserCheck className="w-4 h-4" />,
      allowedRoles: ["super_admin", "community_admin", "event_organizer"],
    },
  ];

  const managementLinks = allManagementLinks.filter((item) => canAccess(item.allowedRoles));

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
      isActive
        ? "bg-[#2563EB]/10 text-[#2563EB]"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;

  const [openCreateComm, setOpenCreateComm] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#E2E8F0] px-4 lg:px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <Link to="/" className="flex items-center gap-2 font-bold text-lg text-slate-900">
            <span className="w-8 h-8 rounded-xl bg-[#2563EB] text-white flex items-center justify-center text-sm">
              EH
            </span>
            EventHub
          </Link>
        </div>

        {/* Community Selector + User Info */}
        <div className="flex items-center gap-3">
          {memberships.length > 0 && (
            <select
              value={activeMembership?.community_id || ""}
              onChange={(e) => setSelectedCommunityId(e.target.value)}
              className="hidden sm:block h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-slate-700"
            >
              {memberships.map((m) => (
                <option key={m.community_id} value={m.community_id}>
                  {m.community_name} ({m.role_name})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setOpenCreateComm(true)}
            className="h-9 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Tạo cộng đồng
          </button>

          <div className="flex items-center gap-2.5 pl-2 border-l border-[#E2E8F0]">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-semibold text-slate-900 leading-tight">{user?.full_name}</div>
              <div className="text-xs text-[#64748B] capitalize">{currentRole.replace("_", " ")}</div>
            </div>
            <button
              onClick={handleLogout}
              title="Đăng xuất"
              className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-[#E63946] transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Sidebar */}
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-20 w-64 bg-white border-r border-[#E2E8F0] pt-20 lg:pt-6 pb-6 px-4 flex flex-col gap-6 transform transition-transform ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          <div>
            <p className="px-3 text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-2">
              Thành viên
            </p>
            <nav className="space-y-1">
              {memberLinks.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.to === "/"} className={navLinkClass}>
                  {item.icon}
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          {managementLinks.length > 0 && (
            <div>
              <p className="px-3 text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                Quản trị & Tổ chức
              </p>
              <nav className="space-y-1">
                {managementLinks.map((item) => (
                  <NavLink key={item.to} to={item.to} className={navLinkClass}>
                    {item.icon}
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            </div>
          )}
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
      <CreateCommunityModal
        open={openCreateComm}
        onClose={() => setOpenCreateComm(false)}
        onCreated={(newCommId) => {
          setSelectedCommunityId(newCommId);
          navigate("/manage/dashboard");
        }}
      />
    </div>
  );
};