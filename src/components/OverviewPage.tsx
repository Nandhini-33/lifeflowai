import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Database,
  Loader2,
  Plus,
} from 'lucide-react';
import type { AppPage, DailySchedule, TaskItem } from '../types/lifeflow';
import {
  formatDeadlineLabel,
  formatDuration,
  getTodayDateKey,
  isTaskDueToday,
  isTaskOverdue,
} from '../lib/taskUtils';

interface OverviewPageProps {
  tasks: TaskItem[];
  todaySchedule: DailySchedule | null;
  analyzingPriorities: boolean;
  onAnalyzePriorities: () => void;
  onToggleTask: (task: TaskItem) => void;
  onOpenNewTask: () => void;
  onNavigate: (page: AppPage) => void;
  onLoadDemoData: () => Promise<void>;
  loadingDemo: boolean;
  demoSeeded: boolean;
}

export function OverviewPage({
  tasks,
  todaySchedule,
  analyzingPriorities,
  onAnalyzePriorities,
  onToggleTask,
  onOpenNewTask,
  onNavigate,
  onLoadDemoData,
  loadingDemo,
  demoSeeded,
}: OverviewPageProps) {
  const nowMs = Date.now();
  const totalCount = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const pendingTasks = tasks.filter((t) => t.status === 'pending');
  const overdueTasks = pendingTasks.filter((t) => isTaskOverdue(t, nowMs));

  const todayKey = getTodayDateKey();
  const todayTasks = tasks.filter(
    (t) => isTaskDueToday(t) || (t.completedAt && t.completedAt.startsWith(todayKey)),
  );
  const todayDoneCount = todayTasks.filter((t) => t.status === 'completed').length;
  const todayPct = todayTasks.length > 0 ? Math.round((todayDoneCount / todayTasks.length) * 100) : 0;

  const weekAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  const completedThisWeek = completedTasks.filter((t) => {
    if (!t.completedAt) return false;
    const ms = new Date(t.completedAt).getTime();
    return Number.isFinite(ms) && ms >= weekAgoMs;
  }).length;
  const weeklyDenominator = pendingTasks.length + completedThisWeek;
  const weeklyPct =
    weeklyDenominator > 0 ? Math.round((completedThisWeek / weeklyDenominator) * 100) : 0;

  const priorityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const topPriorities = [...pendingTasks]
    .sort((a, b) => {
      if (a.aiPriorityRank > 0 && b.aiPriorityRank > 0) {
        return a.aiPriorityRank - b.aiPriorityRank;
      }
      const aOver = isTaskOverdue(a, nowMs) ? 0 : 1;
      const bOver = isTaskOverdue(b, nowMs) ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      const pDiff = (priorityOrder[a.priority] ?? 2) - (priorityOrder[b.priority] ?? 2);
      if (pDiff !== 0) return pDiff;
      return a.deadline.localeCompare(b.deadline);
    })
    .slice(0, 5);

  if (totalCount === 0) {
    return (
      <div className="space-y-8">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-4">
          <h2 className="text-xl font-semibold text-[#0F172A]">Your workspace is ready</h2>
          <p className="text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
            No tasks have been added yet. Create your first real task, or load optional sample
            demo tasks to test priority analysis, scheduling, and adaptive rescheduling.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenNewTask}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add First Task
            </button>
            {!demoSeeded && (
              <button
                type="button"
                onClick={onLoadDemoData}
                disabled={loadingDemo}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg hover:bg-[#F1F5F9] disabled:opacity-60 cursor-pointer"
              >
                {loadingDemo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                {loadingDemo ? 'Loading Demo Tasks...' : 'Load Optional Sample Tasks'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* KPI Strip — real database metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Total Tasks</p>
          <p className="text-3xl font-semibold text-[#0F172A] tabular-nums font-mono mt-1">
            {totalCount}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Personal &amp; professional</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Completed</p>
          <p className="text-3xl font-semibold text-[#15803D] tabular-nums font-mono mt-1">
            {completedTasks.length}
          </p>
          <p className="text-xs text-[#64748B] mt-1">{completedThisWeek} in the last 7 days</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Pending</p>
          <p className="text-3xl font-semibold text-[#0F172A] tabular-nums font-mono mt-1">
            {pendingTasks.length}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Ready for scheduling</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B]">Overdue</p>
          <p
            className={`text-3xl font-semibold tabular-nums font-mono mt-1 ${
              overdueTasks.length > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'
            }`}
          >
            {overdueTasks.length}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            {overdueTasks.length > 0 ? 'Needs attention first' : 'All deadlines on track'}
          </p>
        </div>
      </section>

      {/* Progress Row */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A]">Daily Progress</h2>
            <span className="text-sm font-mono font-medium text-[#0F172A] tabular-nums">
              {todayPct}%
            </span>
          </div>
          <div className="h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1D4ED8] rounded-full transition-all"
              style={{ width: `${todayPct}%` }}
            />
          </div>
          <p className="text-xs text-[#64748B] tabular-nums">
            {todayDoneCount} of {todayTasks.length} tasks due or completed today
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A]">Weekly Progress</h2>
            <span className="text-sm font-mono font-medium text-[#0F172A] tabular-nums">
              {weeklyPct}%
            </span>
          </div>
          <div className="h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#15803D] rounded-full transition-all"
              style={{ width: `${weeklyPct}%` }}
            />
          </div>
          <p className="text-xs text-[#64748B] tabular-nums">
            {completedThisWeek} completed this week · {pendingTasks.length} pending
          </p>
        </div>
      </section>

      {/* Overdue Alert Panel (only shown when real overdue tasks exist) */}
      {overdueTasks.length > 0 && (
        <section className="bg-white border border-red-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[#B91C1C]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <h2 className="text-sm font-semibold">
                Overdue Tasks ({overdueTasks.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="text-xs font-medium text-[#B91C1C] hover:underline cursor-pointer"
            >
              Reschedule now
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {overdueTasks.slice(0, 4).map((task) => (
              <div key={task.id} className="py-2.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task)}
                    aria-label={`Mark ${task.title} complete`}
                    className="text-[#64748B] hover:text-[#15803D] cursor-pointer shrink-0"
                  >
                    <Circle className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{task.title}</p>
                    <p className="text-xs text-[#64748B]">
                      {task.category} · Due {formatDeadlineLabel(task.deadline)} · {formatDuration(task.estimatedMinutes)}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-[#B91C1C] shrink-0">Overdue</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Split: Top Priorities & Today's Schedule */}
      <section className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Top Priorities</h2>
              <p className="text-xs text-[#64748B]">
                Ranked by AI priority analysis, urgency, and deadlines
              </p>
            </div>
            <button
              type="button"
              onClick={onAnalyzePriorities}
              disabled={analyzingPriorities || pendingTasks.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] rounded-lg hover:bg-blue-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {analyzingPriorities && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {analyzingPriorities ? 'Analyzing...' : 'Analyze Priorities'}
            </button>
          </div>

          {topPriorities.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#64748B]">
              Every task is complete. Enjoy the clear slate or add new tasks.
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {topPriorities.map((task) => {
                const overdue = isTaskOverdue(task, nowMs);
                return (
                  <div key={task.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleTask(task)}
                        aria-label={`Mark ${task.title} complete`}
                        className="mt-0.5 text-[#64748B] hover:text-[#15803D] shrink-0 cursor-pointer"
                      >
                        {task.status === 'completed' ? (
                          <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                        ) : (
                          <Circle className="w-4 h-4" />
                        )}
                      </button>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-medium text-[#0F172A] truncate">
                          {task.aiPriorityRank > 0 ? `${task.aiPriorityRank}. ` : ''}
                          {task.title}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {task.scope === 'professional' ? 'Professional' : 'Personal'} · {task.category} ·{' '}
                          <span className={overdue ? 'text-[#B91C1C] font-medium' : ''}>
                            {overdue ? 'Overdue: ' : 'Due '}
                            {formatDeadlineLabel(task.deadline)}
                          </span>{' '}
                          · <span className="font-mono tabular-nums">{formatDuration(task.estimatedMinutes)}</span>
                        </p>
                        {task.aiReason && (
                          <p className="text-xs text-[#475569] leading-relaxed pt-0.5">
                            {task.aiQuadrant ? `${task.aiQuadrant} — ` : ''}
                            {task.aiReason}
                          </p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-medium capitalize shrink-0 ${
                        task.priority === 'high'
                          ? 'text-[#B45309]'
                          : task.priority === 'medium'
                          ? 'text-[#1D4ED8]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {task.priority}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-2 border-t border-[#F1F5F9]">
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
            >
              Manage all tasks <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Today&apos;s Schedule</h2>
              <p className="text-xs text-[#64748B] font-mono tabular-nums">{todayKey}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open Planner
            </button>
          </div>

          {!todaySchedule || todaySchedule.blocks.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <CalendarClock className="w-7 h-7 text-[#94A3B8] mx-auto" />
              <p className="text-sm text-[#475569]">No daily schedule saved for today yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] cursor-pointer"
              >
                Generate AI Schedule
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {todaySchedule.blocks.slice(0, 6).map((block) => (
                <div key={block.id} className="py-2.5 flex items-baseline gap-3">
                  <span className="text-xs font-mono tabular-nums text-[#64748B] w-24 shrink-0">
                    {block.startTime}–{block.endTime}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm truncate ${
                        block.isBreak ? 'text-[#64748B] italic' : 'font-medium text-[#0F172A]'
                      }`}
                    >
                      {block.title}
                    </p>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {block.durationMinutes} min · {block.category}
                    </p>
                  </div>
                </div>
              ))}
              {todaySchedule.blocks.length > 6 && (
                <p className="pt-2.5 text-xs text-[#64748B]">
                  +{todaySchedule.blocks.length - 6} more block(s) in AI Schedule
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
