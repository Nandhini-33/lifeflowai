import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  TASK_CATEGORIES,
  type PriorityAnalysisResult,
  type TaskItem,
} from '../types/lifeflow';
import {
  formatDeadlineLabel,
  formatDuration,
  isTaskOverdue,
} from '../lib/taskUtils';

interface TasksPageProps {
  tasks: TaskItem[];
  analyzingPriorities: boolean;
  latestAnalysis: PriorityAnalysisResult | null;
  analysisError: string;
  onAnalyzePriorities: () => void;
  onOpenNewTask: () => void;
  onEditTask: (task: TaskItem) => void;
  onToggleTask: (task: TaskItem) => void;
  onDeleteTask: (taskId: string) => Promise<void>;
}

type StatusFilter = 'all' | 'pending' | 'completed' | 'overdue';
type ScopeFilter = 'all' | 'personal' | 'professional';
type SortKey = 'aiRank' | 'deadline' | 'priority' | 'duration';

export function TasksPage({
  tasks,
  analyzingPriorities,
  latestAnalysis,
  analysisError,
  onAnalyzePriorities,
  onOpenNewTask,
  onEditTask,
  onToggleTask,
  onDeleteTask,
}: TasksPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortKey, setSortKey] = useState<SortKey>('deadline');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const nowMs = Date.now();

  const overdueTasks = useMemo(
    () => tasks.filter((t) => isTaskOverdue(t, nowMs)),
    [tasks, nowMs],
  );

  const pendingCount = useMemo(
    () => tasks.filter((t) => t.status === 'pending').length,
    [tasks],
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const priorityRank: Record<string, number> = { high: 0, medium: 1, low: 2 };

    return tasks
      .filter((t) => {
        if (q) {
          const hit =
            t.title.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q);
          if (!hit) return false;
        }
        if (scopeFilter !== 'all' && t.scope !== scopeFilter) return false;
        if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;

        if (statusFilter === 'pending' && t.status !== 'pending') return false;
        if (statusFilter === 'completed' && t.status !== 'completed') return false;
        if (statusFilter === 'overdue' && !isTaskOverdue(t, nowMs)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortKey === 'aiRank') {
          const aHas = a.aiPriorityRank > 0 && a.status === 'pending';
          const bHas = b.aiPriorityRank > 0 && b.status === 'pending';
          if (aHas && bHas) return a.aiPriorityRank - b.aiPriorityRank;
          if (aHas) return -1;
          if (bHas) return 1;
        }
        if (sortKey === 'priority') {
          const diff = (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2);
          if (diff !== 0) return diff;
        }
        if (sortKey === 'duration') {
          return b.estimatedMinutes - a.estimatedMinutes;
        }
        return a.deadline.localeCompare(b.deadline);
      });
  }, [tasks, searchQuery, statusFilter, scopeFilter, categoryFilter, sortKey, nowMs]);

  async function handleConfirmDelete(taskId: string) {
    setDeletingId(taskId);
    try {
      await onDeleteTask(taskId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          {(
            [
              { id: 'all', label: `All (${tasks.length})` },
              { id: 'pending', label: `Pending (${pendingCount})` },
              { id: 'completed', label: `Completed (${tasks.length - pendingCount})` },
              { id: 'overdue', label: `Overdue (${overdueTasks.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onAnalyzePriorities}
            disabled={analyzingPriorities || pendingCount === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] rounded-lg hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {analyzingPriorities && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {analyzingPriorities ? 'Analyzing...' : 'AI Priority Analysis'}
          </button>
          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Task
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {analysisError && (
        <div className="bg-red-50 border border-red-200 text-[#B91C1C] text-sm rounded-xl px-4 py-3">
          {analysisError}
        </div>
      )}

      {/* Latest AI Priority Summary */}
      {latestAnalysis && latestAnalysis.topTaskTitle && (
        <section className="bg-white border border-[#BFDBFE] rounded-xl p-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              AI Recommendation: Start with &ldquo;{latestAnalysis.topTaskTitle}&rdquo;
            </h2>
            <span className="text-xs text-[#1D4ED8] font-medium">Priorities updated</span>
          </div>
          <p className="text-sm text-[#475569] leading-relaxed">
            {latestAnalysis.topTaskExplanation}
          </p>
          {latestAnalysis.summary && (
            <p className="text-xs text-[#64748B] pt-1">{latestAnalysis.summary}</p>
          )}
        </section>
      )}

      {/* Separate Overdue Tasks Section (only shown when overdue tasks exist and user isn't filtering exclusively to completed) */}
      {overdueTasks.length > 0 && statusFilter !== 'completed' && statusFilter !== 'overdue' && (
        <section className="bg-white border border-red-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#B91C1C]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <h2 className="text-sm font-semibold">
              Overdue Tasks — Attention Required ({overdueTasks.length})
            </h2>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {overdueTasks.map((task) => (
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
                      {task.category} · Due {formatDeadlineLabel(task.deadline)} ·{' '}
                      <span className="font-mono tabular-nums">{formatDuration(task.estimatedMinutes)}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onEditTask(task)}
                  className="text-xs font-medium text-[#1D4ED8] hover:underline shrink-0 cursor-pointer"
                >
                  Update
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & Filter Row */}
      <div className="grid sm:grid-cols-12 gap-3">
        <div className="sm:col-span-5 relative">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks by title, description, or category..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
          />
        </div>
        <div className="sm:col-span-2">
          <select
            aria-label="Filter by scope"
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as ScopeFilter)}
            className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#334155]"
          >
            <option value="all">All scopes</option>
            <option value="professional">Professional</option>
            <option value="personal">Personal</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#334155]"
          >
            <option value="All">All categories</option>
            {TASK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <select
            aria-label="Sort tasks"
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#334155]"
          >
            <option value="deadline">Sort: Deadline</option>
            <option value="aiRank">Sort: AI Rank</option>
            <option value="priority">Sort: Priority</option>
            <option value="duration">Sort: Duration</option>
          </select>
        </div>
      </div>

      {/* Main Task List */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {filteredTasks.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <p className="text-sm font-medium text-[#0F172A]">No matching tasks</p>
            <p className="text-xs text-[#64748B]">
              Try clearing your filters or create a new task.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {filteredTasks.map((task) => {
              const overdue = isTaskOverdue(task, nowMs);
              const confirming = confirmDeleteId === task.id;
              return (
                <div
                  key={task.id}
                  className="p-4 hover:bg-[#F8FAFC] transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task)}
                      aria-label={
                        task.status === 'completed'
                          ? `Mark ${task.title} as pending`
                          : `Mark ${task.title} as completed`
                      }
                      className="mt-0.5 text-[#64748B] hover:text-[#15803D] shrink-0 cursor-pointer"
                    >
                      {task.status === 'completed' ? (
                        <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <p
                          className={`text-sm font-semibold ${
                            task.status === 'completed'
                              ? 'line-through text-[#94A3B8]'
                              : 'text-[#0F172A]'
                          }`}
                        >
                          {task.aiPriorityRank > 0 && task.status === 'pending'
                            ? `#${task.aiPriorityRank} `
                            : ''}
                          {task.title}
                        </p>
                        {task.aiQuadrant && task.status === 'pending' && (
                          <span className="text-xs font-medium text-[#1D4ED8]">
                            {task.aiQuadrant}
                          </span>
                        )}
                      </div>

                      {task.description && (
                        <p className="text-xs text-[#475569] leading-relaxed">
                          {task.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                        <span className="capitalize">{task.scope}</span>
                        <span aria-hidden="true">·</span>
                        <span>{task.category}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            task.status === 'completed'
                              ? 'text-[#15803D]'
                              : overdue
                              ? 'text-[#B91C1C] font-medium'
                              : ''
                          }
                        >
                          {task.status === 'completed'
                            ? 'Completed'
                            : overdue
                            ? `Overdue: ${formatDeadlineLabel(task.deadline)}`
                            : `Due ${formatDeadlineLabel(task.deadline)}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatDuration(task.estimatedMinutes)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`capitalize font-medium ${
                            task.priority === 'high'
                              ? 'text-[#B45309]'
                              : task.priority === 'medium'
                              ? 'text-[#1D4ED8]'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {task.priority} priority
                        </span>
                      </div>

                      {task.aiReason && task.status === 'pending' && (
                        <p className="text-xs text-[#334155] pt-1">
                          <span className="font-medium text-[#0F172A]">AI rationale:</span>{' '}
                          {task.aiReason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 sm:pl-2">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(task.id)}
                          disabled={deletingId === task.id}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#B91C1C] rounded-lg hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                        >
                          {deletingId === task.id ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          aria-label={`Edit ${task.title}`}
                          className="p-2 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(task.id)}
                          aria-label={`Delete ${task.title}`}
                          className="p-2 rounded-lg text-[#475569] hover:text-[#B91C1C] hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
