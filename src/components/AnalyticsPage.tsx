import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import type { TaskItem } from '../types/lifeflow';
import { formatDuration, isTaskDueToday, isTaskOverdue } from '../lib/taskUtils';

interface AnalyticsPageProps {
  tasks: TaskItem[];
}

export function AnalyticsPage({ tasks }: AnalyticsPageProps) {
  const nowMs = Date.now();

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'completed');
    const pending = tasks.filter((t) => t.status === 'pending');
    const overdue = pending.filter((t) => isTaskOverdue(t, nowMs));
    const totalEstimatedMinutes = pending.reduce((sum, t) => sum + t.estimatedMinutes, 0);

    const todayTasks = tasks.filter((t) => isTaskDueToday(t));
    const todayCompleted = todayTasks.filter((t) => t.status === 'completed').length;
    const dailyPct =
      todayTasks.length > 0 ? Math.round((todayCompleted / todayTasks.length) * 100) : 0;

    // 7-day completion trend using real completedAt timestamps
    const days: Array<{ key: string; label: string; completed: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString([], { weekday: 'short' });
      const count = completed.filter((t) => t.completedAt && t.completedAt.startsWith(key)).length;
      days.push({ key, label, completed: count });
    }

    const weekCompleted = days.reduce((sum, d) => sum + d.completed, 0);
    const weeklyPct =
      total > 0 ? Math.round((completed.length / total) * 100) : 0;

    // Category breakdown
    const catMap = new Map<string, { category: string; pending: number; completed: number }>();
    for (const t of tasks) {
      const entry = catMap.get(t.category) || {
        category: t.category,
        pending: 0,
        completed: 0,
      };
      if (t.status === 'completed') entry.completed += 1;
      else entry.pending += 1;
      catMap.set(t.category, entry);
    }
    const categoryData = Array.from(catMap.values()).sort(
      (a, b) => b.pending + b.completed - (a.pending + a.completed),
    );

    // Priority breakdown
    const priorityData = [
      {
        priority: 'High',
        count: tasks.filter((t) => t.priority === 'high').length,
        color: '#B45309',
      },
      {
        priority: 'Medium',
        count: tasks.filter((t) => t.priority === 'medium').length,
        color: '#1D4ED8',
      },
      {
        priority: 'Low',
        count: tasks.filter((t) => t.priority === 'low').length,
        color: '#64748B',
      },
    ];

    const personalCount = tasks.filter((t) => t.scope === 'personal').length;
    const professionalCount = tasks.filter((t) => t.scope === 'professional').length;

    return {
      total,
      completedCount: completed.length,
      pendingCount: pending.length,
      overdueCount: overdue.length,
      totalEstimatedMinutes,
      dailyPct,
      todayCompleted,
      todayTotal: todayTasks.length,
      weekCompleted,
      weeklyPct,
      days,
      categoryData,
      priorityData,
      personalCount,
      professionalCount,
    };
  }, [tasks, nowMs]);

  if (tasks.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-12 text-center space-y-3">
        <BarChart3 className="w-8 h-8 text-[#94A3B8] mx-auto" />
        <h2 className="text-base font-semibold text-[#0F172A]">No productivity data yet</h2>
        <p className="text-sm text-[#64748B] max-w-md mx-auto">
          Charts only show real task records. Add tasks or load optional sample data in Settings to
          see live completion progress and category breakdowns.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Real KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Total Tasks</p>
          <p className="text-3xl font-semibold text-[#0F172A] tabular-nums font-mono mt-1">
            {stats.total}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            {stats.professionalCount} professional · {stats.personalCount} personal
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Completion Rate</p>
          <p className="text-3xl font-semibold text-[#15803D] tabular-nums font-mono mt-1">
            {stats.weeklyPct}%
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            {stats.completedCount} completed · {stats.weekCompleted} in 7 days
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Pending Workload</p>
          <p className="text-3xl font-semibold text-[#0F172A] tabular-nums font-mono mt-1">
            {stats.pendingCount}
          </p>
          <p className="text-xs text-[#64748B] mt-1 tabular-nums">
            {formatDuration(stats.totalEstimatedMinutes)} estimated
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Overdue</p>
          <p
            className={`text-3xl font-semibold tabular-nums font-mono mt-1 ${
              stats.overdueCount > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'
            }`}
          >
            {stats.overdueCount}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Daily goal: {stats.dailyPct}% ({stats.todayCompleted}/{stats.todayTotal})
          </p>
        </div>
      </section>

      {/* Charts Grid */}
      <section className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Completed Tasks — Last 7 Days
            </h2>
            <p className="text-xs text-[#64748B]">Tracked from actual completion timestamps</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.days} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="completed" name="Completed" fill="#15803D" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Tasks by Category</h2>
            <p className="text-xs text-[#64748B]">Pending vs completed across your real categories</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.categoryData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="category" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="pending" name="Pending" stackId="a" fill="#1D4ED8" radius={[0, 0, 0, 0]} />
                <Bar dataKey="completed" name="Completed" stackId="a" fill="#15803D" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Priority Distribution */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Tasks by Priority Level</h2>
          <p className="text-xs text-[#64748B]">Distribution across High, Medium, and Low tasks</p>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.priorityData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="priority" tick={{ fill: '#334155', fontSize: 12 }} axisLine={false} tickLine={false} width={64} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="count" name="Tasks" radius={[0, 6, 6, 0]}>
                {stats.priorityData.map((entry) => (
                  <Cell key={entry.priority} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
