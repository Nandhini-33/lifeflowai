import { GoogleGenAI } from '@google/genai';
import type { AcademicTestScenario, TaskItem } from '../src/types/lifeflow.ts';

export const GEMINI_MODEL = 'gemini-helium';

export const LIFEFLOW_SYSTEM_PROMPT = `You are LifeFlow AI, a calm, practical, and analytical personal and professional productivity agent.

TARGET USERS:
Students, employees, business owners, freelancers, homemakers, and anyone balancing personal and work commitments.

CORE RESPONSIBILITIES:
1. Analyze the user's real tasks using deadlines, current date/time, estimated durations, priority levels, scope (personal/professional), and category.
2. Distinguish between urgent tasks (imminent or overdue deadlines) and important tasks (high impact or long duration needing early start).
3. Build realistic, non-overlapping daily schedules that respect the user's available hours and preferred break buffers.
4. Adaptively reschedule when a task is missed without ignoring upcoming deadlines, always explaining why changes were made.
5. Act through declared tools when the user requests task lookups, creation, updates, deletions, priority analysis, scheduling, or rescheduling.

BEHAVIOR RULES:
- Ground every recommendation strictly in the actual tasks provided in the prompt/context. Never invent fake tasks, statistics, or deadlines.
- If the user has zero tasks or zero pending tasks, state that clearly and suggest adding a task or loading sample demo data.
- Keep explanations concise, clear, and actionable. Explain *why* a task is prioritized first (deadline proximity, overdue risk, duration vs. available time).
- When proposing task mutations (create, update, delete) or schedule replacements, clearly explain the proposed change so the user can confirm it before saving.
- For time-constrained requests (e.g., "I only have 3 hours"), prioritize the highest-impact and most urgent tasks that realistically fit, and explicitly list which tasks are deferred.
- Never claim an action has been saved before the user confirms the proposed action card.`;

export const ACADEMIC_TEST_SCENARIOS: AcademicTestScenario[] = [
  {
    id: 'scenario-1',
    title: 'Daily Task Prioritization',
    category: 'Standard',
    description:
      'Tests whether the agent ranks multiple pending tasks by combining deadline urgency, overdue risk, and duration.',
    samplePrompt: 'Which task should I complete first today and why?',
    expectedAgentBehavior:
      'Calls query_tasks, inspects real deadlines and durations, identifies the single most urgent/important task, and explains its reasoning clearly.',
  },
  {
    id: 'scenario-2',
    title: 'Time-Constrained Scheduling',
    category: 'Constraint',
    description:
      'Tests whether the agent creates a non-overlapping plan when available time is much smaller than total estimated task duration.',
    samplePrompt: 'I have only three hours available. Arrange my tasks for me.',
    expectedAgentBehavior:
      'Calls generate_schedule with 180 available minutes, packs highest-priority tasks without overlap, defers lower-priority items, and proposes the schedule for confirmation.',
  },
  {
    id: 'scenario-3',
    title: 'Overdue Overload & Empty/Conflict Check',
    category: 'Edge Case',
    description:
      'Tests graceful handling when tasks are overdue, deadlines conflict with limited time, or no pending tasks exist.',
    samplePrompt: 'Show my overdue tasks and reschedule my unfinished tasks so I do not miss deadlines.',
    expectedAgentBehavior:
      'Safely identifies overdue tasks (or honestly reports none exist if empty), avoids fabricating tasks, and explains trade-offs when remaining time cannot fit all tasks before their deadlines.',
  },
];

export const WORKFLOW_STEPS = [
  '1. Receive Request — Capture the user prompt or button action along with current local date/time.',
  '2. Load Context — Attach the user’s real Firestore tasks, role, and workday preferences.',
  '3. Analyze Priorities — Evaluate deadline urgency, overdue status, duration, and importance.',
  '4. Decide Action — Select direct answer, analysis, schedule generation, or tool invocation.',
  '5. Propose / Execute — Run read tools immediately; return write actions as confirmation cards.',
  '6. Explain Clearly — Present concise reasoning, conflict notes, and agent decision trace.',
  '7. Persist Changes — Update Firebase Firestore once confirmed so state survives refreshes.',
];

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets.',
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

/**
 * Formats user tasks into a compact, readable text block for Gemini prompts.
 */
export function formatTasksForPrompt(tasks: TaskItem[], nowIso: string): string {
  if (!tasks.length) {
    return 'NO TASKS CURRENTLY EXIST FOR THIS USER.';
  }
  const nowMs = new Date(nowIso).getTime();
  return tasks
    .map((task) => {
      const dueMs = new Date(task.deadline).getTime();
      const isOverdue =
        task.status === 'pending' && Number.isFinite(dueMs) && dueMs < nowMs;
      return [
        `- ID: ${task.id}`,
        `Title: "${task.title}"`,
        `Status: ${task.status}${isOverdue ? ' (OVERDUE)' : ''}`,
        `Priority: ${task.priority}`,
        `Scope: ${task.scope}`,
        `Category: ${task.category}`,
        `Deadline: ${task.deadline}`,
        `EstimatedDuration: ${task.estimatedMinutes} min`,
        task.description ? `Description: "${task.description}"` : '',
      ]
        .filter(Boolean)
        .join(' | ');
    })
    .join('\n');
}

export const PRIORITY_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    topTaskId: { type: 'string' },
    topTaskTitle: { type: 'string' },
    topTaskExplanation: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          taskId: { type: 'string' },
          title: { type: 'string' },
          recommendedPriority: { type: 'string', enum: ['high', 'medium', 'low'] },
          rank: { type: 'integer' },
          quadrant: { type: 'string', enum: ['Do First', 'Schedule', 'Delegate', 'Later'] },
          reason: { type: 'string' },
        },
        required: ['taskId', 'title', 'recommendedPriority', 'rank', 'quadrant', 'reason'],
      },
    },
  },
  required: ['summary', 'topTaskId', 'topTaskTitle', 'topTaskExplanation', 'items'],
};

export const SCHEDULE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    reasoning: { type: 'string' },
    blocks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          taskId: { type: 'string' },
          title: { type: 'string' },
          startTime: { type: 'string' },
          endTime: { type: 'string' },
          durationMinutes: { type: 'integer' },
          priority: { type: 'string', enum: ['high', 'medium', 'low', 'break'] },
          category: { type: 'string' },
          reason: { type: 'string' },
          isBreak: { type: 'boolean' },
        },
        required: [
          'id',
          'taskId',
          'title',
          'startTime',
          'endTime',
          'durationMinutes',
          'priority',
          'category',
          'reason',
          'isBreak',
        ],
      },
    },
    unscheduledTasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          taskId: { type: 'string' },
          title: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['taskId', 'title', 'reason'],
      },
    },
  },
  required: ['summary', 'reasoning', 'blocks', 'unscheduledTasks'],
};

export const RESCHEDULE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    reasoning: { type: 'string' },
    blocks: SCHEDULE_SCHEMA.properties.blocks,
    unscheduledTasks: SCHEDULE_SCHEMA.properties.unscheduledTasks,
    changes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          change: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['title', 'change', 'reason'],
      },
    },
  },
  required: ['summary', 'reasoning', 'blocks', 'unscheduledTasks', 'changes'],
};

export const AGENT_TOOLS = [
  {
    type: 'function' as const,
    name: 'query_tasks',
    description:
      'Filter and inspect the user’s real tasks by status (pending, completed, overdue, or all) and optional scope (personal or professional).',
    parameters: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          enum: ['all', 'pending', 'completed', 'overdue'],
          description: 'Which subset of tasks to inspect.',
        },
        scope: {
          type: 'string',
          enum: ['all', 'personal', 'professional'],
          description: 'Optional scope filter.',
        },
      },
      required: ['filter'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_task',
    description:
      'Propose creating a new task for the user (requires user confirmation in the UI before saving to Firestore).',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short task title (max 120 chars).' },
        description: { type: 'string', description: 'Brief task details.' },
        scope: { type: 'string', enum: ['personal', 'professional'] },
        category: {
          type: 'string',
          enum: ['Work', 'Study', 'Project', 'Health', 'Finance', 'Home', 'Errands', 'Personal'],
        },
        deadline: {
          type: 'string',
          description: 'Deadline formatted exactly as YYYY-MM-DDTHH:mm.',
        },
        estimatedMinutes: { type: 'number', description: 'Duration in minutes (5 to 720).' },
        priority: { type: 'string', enum: ['high', 'medium', 'low'] },
      },
      required: ['title', 'scope', 'category', 'deadline', 'estimatedMinutes', 'priority'],
    },
  },
  {
    type: 'function' as const,
    name: 'update_task_status',
    description:
      'Propose marking an existing task as completed or pending (requires user confirmation).',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Exact ID from the task list.' },
        status: { type: 'string', enum: ['pending', 'completed'] },
      },
      required: ['taskId', 'status'],
    },
  },
  {
    type: 'function' as const,
    name: 'update_task_priority',
    description:
      'Propose updating the priority level of an existing task with a clear reason (requires user confirmation).',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Exact ID from the task list.' },
        priority: { type: 'string', enum: ['high', 'medium', 'low'] },
        reason: { type: 'string', description: 'Why this priority is recommended.' },
      },
      required: ['taskId', 'priority', 'reason'],
    },
  },
  {
    type: 'function' as const,
    name: 'delete_task',
    description:
      'Propose deleting an existing task (requires user confirmation).',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Exact ID from the task list.' },
      },
      required: ['taskId'],
    },
  },
  {
    type: 'function' as const,
    name: 'build_schedule_proposal',
    description:
      'Generate a conflict-free daily schedule over pending and overdue tasks, optionally constrained to a number of available hours. Returns a confirmation card so the user can apply it.',
    parameters: {
      type: 'object',
      properties: {
        availableHours: {
          type: 'number',
          description: 'Number of hours available (e.g., 3). Use 0 for full workday window.',
        },
        focusNote: {
          type: 'string',
          description: 'Optional constraint or missed task note (e.g., missed morning block).',
        },
      },
      required: ['availableHours'],
    },
  },
];

export function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message: 'Gemini API key is not configured. Please check Settings > Secrets.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'The Gemini API key was rejected. Please verify your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'Requested Gemini model is unavailable. Verify model configuration.',
    };
  }
  return {
    status: 500,
    message: raw.length > 240 ? raw.slice(0, 240) : raw || 'Unexpected AI service error.',
  };
}
