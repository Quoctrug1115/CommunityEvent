import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";

export interface CategoryStat {
  category_name: string;
  event_count: number;
}

export interface EventPerfStat {
  event_id?: string;
  title: string;
  confirmed_count: number;
  checked_in_count: number;
  capacity?: number | null;
}

interface AnalyticsChartsProps {
  categories: CategoryStat[];
  events: EventPerfStat[];
}

const PIE_COLORS = ["#2563EB", "#10B981", "#F59E0B", "#8B5CF6", "#EC4899", "#06B6D4"];

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({ categories, events }) => {
  // Rút gọn tên sự kiện quá dài để trục X không bị chồng chữ
  const barData = events.map((ev) => ({
    name: ev.title.length > 22 ? ev.title.slice(0, 22) + "…" : ev.title,
    fullTitle: ev.title,
    "Đăng ký xác nhận": ev.confirmed_count,
    "Đã check-in": ev.checked_in_count,
  }));

  const pieData = categories.map((c) => ({
    name: c.category_name || "Chưa phân loại",
    value: c.event_count,
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Biểu đồ cột: Đăng ký vs Check-in theo sự kiện */}
      <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-2xl p-5">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">So sánh Đăng ký & Check-in theo sự kiện</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Đối chiếu số lượng vé đã xác nhận với lượt tham dự thực tế.
          </p>
        </div>

        {barData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-sm text-[#64748B]">
            Chưa có dữ liệu sự kiện để hiển thị biểu đồ.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: "#F8FAFC" }}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTitle || ""}
                />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                <Bar dataKey="Đăng ký xác nhận" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={44} />
                <Bar dataKey="Đã check-in" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Biểu đồ tròn (Donut): Phân bổ sự kiện theo danh mục */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">Phân bổ theo danh mục</h2>
          <p className="text-xs text-[#64748B] mt-0.5">Tỷ trọng số lượng sự kiện trong cộng đồng.</p>
        </div>

        {pieData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-sm text-[#64748B]">
            Chưa có danh mục nào.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={4}
                >
                  {pieData.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: any) => [`${value} sự kiện`, "Số lượng"]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: "12px" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};