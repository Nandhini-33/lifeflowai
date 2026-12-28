/**
 * Shared types and validation constants for LifeFlow AI.
 * Constants mirror firebase-blueprint.json verbatim so client validation,
 * server validation, and Firestore security rules stay synchronized.
 */

export const USER_ROLES = [
  'Student',
  'Employee',
  'Business Owner',
  'Freelancer',
  'Homemaker',
  'Other',
] as const;

export const TASK_SCOPES = ['personal', 'professional'] as const;

export const TASK_CATEGORIES = [
  'Work',
  'Study',
  'Project',
  'Health',
  'Finance',
  'Home',
  'Errands',
  'Personal',
] as const;

export const TASK_PRIORITIES = ['high', 'medium', 'low'] as const;
export const TASK_STATUSES = ['pending', 'completed'] as const;
export const AI_QUADRANTS = ['', 'Do First', 'Schedule', 'Delegate', 'Later'] as const;

export const FIELD_LIMITS = {
  DISPLAY_NAME_MAX: 100,
  TITLE_MAX: 120,
  DESCRIPTION_MAX: 1000,
  AI_REASON_MAX: 400,
  ESTIMATED_MIN: 5,
  ESTIMATED_MAX: 720,
  BREAK_MIN: 0,
  BREAK_MAX: 60,
  SCHEDULE_SUMMARY_MAX: 600,
  SCHEDULE_REASONING_MAX: 1200,
  SCHEDULE_BLOCKS_MAX: 30,
  MISSED_TITLE_MAX: 160,
  CHAT_CONTENT_MAX: 6000,
  CHAT_TRACE_MAX: 1500,
} as const;

export const PATTERNS = {
  TIME_HHMM: /^([01][0-9]|2[0-3]):[0-5][0-9]$/,
  DATE_KEY: /^\d{4}-\d{2}-\d{2}$/,
  DEADLINE: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
  DOC_ID: /^[a-zA-Z0-9_\-]+$/,
} as const;

export type UserRole = (typeof USER_ROLES)[number];
export type TaskScope = (typeof TASK_SCOPES)[number];
export type TaskCategory = (typeof TASK_CATEGORIES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type AiQuadrant = (typeof AI_QUADRANTS)[number];

export interface UserProfile {
  ownerId: string;
  displayName: string;
  userRole: UserRole;
  defaultStartTime: string;
  defaultEndTime: string;
  breakMinutes: number;
  demoSeeded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaskItem {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  scope: TaskScope;
  category: TaskCategory;
  deadline: string; // YYYY-MM-DDTHH:mm
  estimatedMinutes: number;
  priority: TaskPriority;
  status: TaskStatus;
  aiReason: string;
  aiQuadrant: AiQuadrant;
  aiPriorityRank: number;
  completedAt: string; // ISO string or ''
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaskFormInput {
  title: string;
  description: string;
  scope: TaskScope;
  category: TaskCategory;
  deadline: string;
  estimatedMinutes: number;
  priority: TaskPriority;
}

export interface ScheduleBlock {
  id: string;
  taskId: string; // empty string for breaks
  title: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  priority: TaskPriority | 'break';
  category: string;
  reason: string;
  isBreak: boolean;
}

export interface DailySchedule {
  id: string;
  ownerId: string;
  dateKey: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  summary: string;
  reasoning: string;
  missedTaskTitle: string;
  blocks: ScheduleBlock[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PriorityAnalysisItem {
  taskId: string;
  title: string;
  recommendedPriority: TaskPriority;
  rank: number;
  quadrant: Exclude<AiQuadrant, ''>;
  reason: string;
}

export interface PriorityAnalysisResult {
  summary: string;
  topTaskId: string;
  topTaskTitle: string;
  topTaskExplanation: string;
  items: PriorityAnalysisItem[];
}

export interface UnscheduledTaskNote {
  taskId: string;
  title: string;
  reason: string;
}

export interface ScheduleGenerationResult {
  summary: string;
  reasoning: string;
  startTime: string;
  endTime: string;
  blocks: ScheduleBlock[];
  unscheduledTasks: UnscheduledTaskNote[];
}

export interface RescheduleChangeItem {
  title: string;
  change: string;
  reason: string;
}

export interface RescheduleResult extends ScheduleGenerationResult {
  missedTaskTitle: string;
  changes: RescheduleChangeItem[];
}

export type ProposedAction =
  | {
      id: string;
      type: 'create_task';
      label: string;
      payload: TaskFormInput;
    }
  | {
      id: string;
      type: 'update_task_status';
      label: string;
      taskId: string;
      taskTitle: string;
      status: TaskStatus;
    }
  | {
      id: string;
      type: 'update_task_priority';
      label: string;
      taskId: string;
      taskTitle: string;
      priority: TaskPriority;
      reason: string;
    }
  | {
      id: string;
      type: 'delete_task';
      label: string;
      taskId: string;
      taskTitle: string;
    }
  | {
      id: string;
      type: 'apply_schedule';
      label: string;
      schedule: ScheduleGenerationResult;
    };

export interface AgentTraceStep {
  step: string;
  detail: string;
}

export interface ChatMessageItem {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  traceSummary: string;
  createdAt?: unknown;
  proposedActions?: ProposedAction[];
  traceSteps?: AgentTraceStep[];
}

export interface ChatApiResponse {
  reply: string;
  traceSteps: AgentTraceStep[];
  proposedActions: ProposedAction[];
}

export interface AcademicTestScenario {
  id: string;
  title: string;
  category: 'Standard' | 'Constraint' | 'Edge Case';
  description: string;
  samplePrompt: string;
  expectedAgentBehavior: string;
}

export interface SystemInfoResponse {
  model: string;
  purpose: string;
  targetUsers: string;
  systemPrompt: string;
  workflowSteps: string[];
  testScenarios: AcademicTestScenario[];
}

export type AppPage =
  | 'overview'
  | 'tasks'
  | 'schedule'
  | 'assistant'
  | 'analytics'
  | 'settings';
