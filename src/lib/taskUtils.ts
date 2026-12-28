import {
  FIELD_LIMITS,
  PATTERNS,
  type ScheduleBlock,
  type TaskFormInput,
  type TaskItem,
} from '../types/lifeflow';

/**
 * Formats a Date into local "YYYY-MM-DDTHH:mm" for datetime-local inputs.
 */
export function toLocalDateTimeInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultDeadline(hoursAhead = 4): string {
  const d = new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return toLocalDateTimeInput(d);
}

export function isTaskOverdue(task: TaskItem, nowMs = Date.now()): boolean {
  if (task.status === 'completed') return false;
  const dueMs = new Date(task.deadline).getTime();
  return Number.isFinite(dueMs) && dueMs < nowMs;
}

export function isTaskDueToday(task: TaskItem): boolean {
  return task.deadline.startsWith(getTodayDateKey());
}

export function formatDeadlineLabel(deadline: string): string {
  const dt = new Date(deadline);
  if (!Number.isFinite(dt.getTime())) return deadline;
  const todayKey = getTodayDateKey();
  const datePart = deadline.slice(0, 10);
  const timeText = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (datePart === todayKey) return `Today, ${timeText}`;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  if (datePart === tomorrowKey) return `Tomorrow, ${timeText}`;
  return dt.toLocaleDateString([], { month: 'short', day: 'numeric' }) + `, ${timeText}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m}m`;
}

export function validateTaskInput(
  input: TaskFormInput,
  requireFuture = false,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const trimmedTitle = input.title.trim();

  if (!trimmedTitle) {
    errors.title = 'Task title is required.';
  } else if (trimmedTitle.length > FIELD_LIMITS.TITLE_MAX) {
    errors.title = `Title must be ${FIELD_LIMITS.TITLE_MAX} characters or fewer.`;
  }

  if (input.description.length > FIELD_LIMITS.DESCRIPTION_MAX) {
    errors.description = `Description must be ${FIELD_LIMITS.DESCRIPTION_MAX} characters or fewer.`;
  }

  if (!PATTERNS.DEADLINE.test(input.deadline)) {
    errors.deadline = 'Enter a valid date and time.';
  } else {
    const dt = new Date(input.deadline);
    if (!Number.isFinite(dt.getTime())) {
      errors.deadline = 'Deadline date is invalid.';
    } else if (requireFuture && dt.getTime() < Date.now() - 60 * 1000) {
      errors.deadline = 'Deadline must be in the future (or uncheck to log an overdue task).';
    }
  }

  if (
    !Number.isFinite(input.estimatedMinutes) ||
    input.estimatedMinutes < FIELD_LIMITS.ESTIMATED_MIN ||
    input.estimatedMinutes > FIELD_LIMITS.ESTIMATED_MAX
  ) {
    errors.estimatedMinutes = `Duration must be between ${FIELD_LIMITS.ESTIMATED_MIN} and ${FIELD_LIMITS.ESTIMATED_MAX} minutes.`;
  }

  return errors;
}

export function hhmmToMinutes(val: string): number {
  const [h, m] = val.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/**
 * Checks if any blocks in a schedule overlap in time.
 * Returns human-readable conflict warnings for the schedule editor UI.
 */
export function findScheduleOverlaps(blocks: ScheduleBlock[]): string[] {
  const sorted = [...blocks].sort(
    (a, b) => hhmmToMinutes(a.startTime) - hhmmToMinutes(b.startTime),
  );
  const warnings: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const curr = sorted[i];
    if (hhmmToMinutes(curr.endTime) <= hhmmToMinutes(curr.startTime)) {
      warnings.push(`"${curr.title}" ends before or when it starts.`);
    }
    if (i > 0) {
      const prev = sorted[i - 1];
      if (hhmmToMinutes(curr.startTime) < hhmmToMinutes(prev.endTime)) {
        warnings.push(
          `"${prev.title}" (${prev.startTime}–${prev.endTime}) overlaps with "${curr.title}" (${curr.startTime}–${curr.endTime}).`,
        );
      }
    }
  }
  return warnings;
}

/**
 * Builds optional realistic demo tasks relative to the current date/time.
 * Strictly triggered only when the user clicks "Load Sample Tasks".
 */
export function buildSampleTasks(): TaskFormInput[] {
  const now = new Date();
  const offset = (hours: number) => {
    const d = new Date(now.getTime() + hours * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return toLocalDateTimeInput(d);
  };

  return [
    {
      title: 'Submit AI Agent assignment proposal',
      description: 'Finalize problem statement, system prompt, and three test scenarios before review.',
      scope: 'professional',
      category: 'Study',
      deadline: offset(-3), // Overdue example
      estimatedMinutes: 45,
      priority: 'high',
    },
    {
      title: 'Prepare quarterly project budget sheet',
      description: 'Reconcile vendor invoices and update Q1 forecast totals for the team meeting.',
      scope: 'professional',
      category: 'Work',
      deadline: offset(4),
      estimatedMinutes: 60,
      priority: 'high',
    },
    {
      title: 'Client wireframe feedback call notes',
      description: 'Summarize navigation changes and share revised timeline with stakeholders.',
      scope: 'professional',
      category: 'Project',
      deadline: offset(6),
      estimatedMinutes: 30,
      priority: 'medium',
    },
    {
      title: 'Pay monthly electricity bill',
      description: 'Complete online payment before the late fee window opens.',
      scope: 'personal',
      category: 'Finance',
      deadline: offset(9),
      estimatedMinutes: 15,
      priority: 'medium',
    },
    {
      title: 'Grocery run for weekly meals',
      description: 'Pick up fresh vegetables, oats, coffee beans, and pantry staples.',
      scope: 'personal',
      category: 'Errands',
      deadline: offset(26),
      estimatedMinutes: 45,
      priority: 'low',
    },
    {
      title: 'Evening 30-minute walk or stretch',
      description: 'Step away from screens to recharge before reviewing tomorrow’s schedule.',
      scope: 'personal',
      category: 'Health',
      deadline: offset(10),
      estimatedMinutes: 30,
      priority: 'low',
    },
    {
      title: 'Study Python data structures notes',
      description: 'Review dictionaries, sorting keys, and priority queues for quiz prep.',
      scope: 'professional',
      category: 'Study',
      deadline: offset(30),
      estimatedMinutes: 50,
      priority: 'medium',
    },
  ];
}
