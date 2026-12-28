import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  ACADEMIC_TEST_SCENARIOS,
  AGENT_TOOLS,
  GEMINI_MODEL,
  LIFEFLOW_SYSTEM_PROMPT,
  PRIORITY_ANALYSIS_SCHEMA,
  RESCHEDULE_SCHEMA,
  SCHEDULE_SCHEMA,
  WORKFLOW_STEPS,
  formatGeminiError,
  formatTasksForPrompt,
  getGeminiClient,
} from './server/gemini.ts';
import { minutesToTime, resolveScheduleOverlaps, timeToMinutes } from './server/scheduler.ts';
import type {
  AgentTraceStep,
  ProposedAction,
  RescheduleResult,
  ScheduleBlock,
  ScheduleGenerationResult,
  TaskItem,
} from './src/types/lifeflow.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

// Basic Zod schemas for safe request validation
const TaskInputSchema = z.object({
  id: z.string().min(1).max(128),
  ownerId: z.string().max(128).optional().default(''),
  title: z.string().min(1).max(120),
  description: z.string().max(1000).optional().default(''),
  scope: z.enum(['personal', 'professional']),
  category: z.enum(['Work', 'Study', 'Project', 'Health', 'Finance', 'Home', 'Errands', 'Personal']),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  estimatedMinutes: z.number().min(5).max(720),
  priority: z.enum(['high', 'medium', 'low']),
  status: z.enum(['pending', 'completed']),
  aiReason: z.string().max(400).optional().default(''),
  aiQuadrant: z.enum(['', 'Do First', 'Schedule', 'Delegate', 'Later']).optional().default(''),
  aiPriorityRank: z.number().optional().default(0),
  completedAt: z.string().max(40).optional().default(''),
});

const ScheduleBlockSchema = z.object({
  id: z.string().min(1).max(80),
  taskId: z.string().max(128),
  title: z.string().min(1).max(120),
  startTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  endTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  durationMinutes: z.number().min(5).max(720),
  priority: z.enum(['high', 'medium', 'low', 'break']),
  category: z.string().max(40),
  reason: z.string().max(400),
  isBreak: z.boolean(),
});

const AnalyzeRequestSchema = z.object({
  tasks: z.array(TaskInputSchema).max(60),
  nowIso: z.string().min(10).max(40),
  userRole: z.string().max(40).optional().default('Other'),
});

const ScheduleRequestSchema = z.object({
  tasks: z.array(TaskInputSchema).max(60),
  nowIso: z.string().min(10).max(40),
  startTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  endTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  breakMinutes: z.number().min(0).max(60).optional().default(10),
  availableHours: z.number().min(0).max(18).optional().default(0),
  userRole: z.string().max(40).optional().default('Other'),
  focusNote: z.string().max(400).optional().default(''),
});

const RescheduleRequestSchema = z.object({
  tasks: z.array(TaskInputSchema).max(60),
  currentBlocks: z.array(ScheduleBlockSchema).max(30),
  missedTaskIds: z.array(z.string().max(128)).max(20),
  missedTaskTitles: z.array(z.string().max(120)).max(20),
  nowIso: z.string().min(10).max(40),
  startTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  endTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  breakMinutes: z.number().min(0).max(60).optional().default(10),
  reasonNote: z.string().max(400).optional().default(''),
  userRole: z.string().max(40).optional().default('Other'),
});

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      }),
    )
    .max(16)
    .optional()
    .default([]),
  tasks: z.array(TaskInputSchema).max(60),
  nowIso: z.string().min(10).max(40),
  defaultStartTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/).optional().default('09:00'),
  defaultEndTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/).optional().default('18:00'),
  breakMinutes: z.number().min(0).max(60).optional().default(10),
  userRole: z.string().max(40).optional().default('Other'),
});

function computeWindowEnd(startTime: string, endTime: string, availableHours: number): string {
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (availableHours > 0) {
    const capped = Math.min(23 * 60 + 50, startMin + Math.round(availableHours * 60));
    return minutesToTime(capped);
  }
  if (endMin <= startMin) {
    return minutesToTime(Math.min(23 * 60 + 50, startMin + 480));
  }
  return endTime;
}

async function generateScheduleWithGemini(params: {
  tasks: TaskItem[];
  nowIso: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  availableHours: number;
  userRole: string;
  focusNote: string;
}): Promise<ScheduleGenerationResult> {
  const ai = getGeminiClient();
  const pendingTasks = params.tasks.filter((t) => t.status === 'pending');
  const effectiveEnd = computeWindowEnd(
    params.startTime,
    params.endTime,
    params.availableHours,
  );

  if (pendingTasks.length === 0) {
    return {
      summary: 'No pending tasks are available to schedule right now.',
      reasoning:
        'All tracked tasks are marked completed, or your task list is currently empty. Add a new task or mark a task pending to generate a daily schedule.',
      startTime: params.startTime,
      endTime: effectiveEnd,
      blocks: [],
      unscheduledTasks: [],
    };
  }

  const prompt = `Current local date/time: ${params.nowIso}
User role: ${params.userRole}
Schedule window: ${params.startTime} to ${effectiveEnd} (${
    params.availableHours > 0
      ? `explicitly capped to ${params.availableHours} hours`
      : 'full workday window'
  })
Preferred break buffer between task blocks: ${params.breakMinutes} minutes
${params.focusNote ? `User focus / constraint note: ${params.focusNote}` : ''}

Pending & Overdue Tasks:
${formatTasksForPrompt(pendingTasks, params.nowIso)}

Create a practical, non-overlapping schedule fitting inside ${params.startTime}-${effectiveEnd}.
Rules:
- Use exact taskId and title values from the list above for task blocks (isBreak: false).
- Include short break blocks (isBreak: true, taskId: "", priority: "break", category: "Break") between heavy focus blocks when breakMinutes >= 5 and time permits.
- Prioritize overdue tasks and nearest deadlines first, respecting estimatedMinutes.
- Do NOT exceed ${effectiveEnd}. Put any tasks that cannot fit into unscheduledTasks with an honest reason.
- Provide concise reasoning explaining the order and trade-offs.`;

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction: LIFEFLOW_SYSTEM_PROMPT,
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: SCHEDULE_SCHEMA,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty schedule response.');
  }
  const parsed = JSON.parse(rawText) as {
    summary: string;
    reasoning: string;
    blocks: ScheduleBlock[];
    unscheduledTasks: Array<{ taskId: string; title: string; reason: string }>;
  };

  const cleanBlocks = resolveScheduleOverlaps(parsed.blocks ?? [], params.startTime, effectiveEnd);
  return {
    summary: String(parsed.summary || '').slice(0, 600),
    reasoning: String(parsed.reasoning || '').slice(0, 1200),
    startTime: params.startTime,
    endTime: effectiveEnd,
    blocks: cleanBlocks,
    unscheduledTasks: Array.isArray(parsed.unscheduledTasks) ? parsed.unscheduledTasks : [],
  };
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, model: GEMINI_MODEL });
});

// Academic Assignment Metadata & Real System Prompt
app.get('/api/ai/system-info', (_req: Request, res: Response) => {
  res.json({
    model: GEMINI_MODEL,
    purpose:
      'Help students, employees, freelancers, business owners, and homemakers prioritize tasks, build conflict-free schedules, and adapt when plans change.',
    targetUsers: 'Students, employees, business owners, freelancers, homemakers, and general users.',
    systemPrompt: LIFEFLOW_SYSTEM_PROMPT,
    workflowSteps: WORKFLOW_STEPS,
    testScenarios: ACADEMIC_TEST_SCENARIOS,
  });
});

// Priority Analysis Endpoint
app.post('/api/ai/analyze-priorities', async (req: Request, res: Response) => {
  const parsedReq = AnalyzeRequestSchema.safeParse(req.body);
  if (!parsedReq.success) {
    res.status(400).json({ error: 'Invalid request payload for priority analysis.' });
    return;
  }

  const { tasks, nowIso, userRole } = parsedReq.data;
  const pendingTasks = tasks.filter((t) => t.status === 'pending') as TaskItem[];
  if (pendingTasks.length === 0) {
    res.json({
      summary: 'No pending tasks to analyze.',
      topTaskId: '',
      topTaskTitle: '',
      topTaskExplanation: 'Add a pending task to run AI priority analysis.',
      items: [],
    });
    return;
  }

  try {
    const ai = getGeminiClient();
    const prompt = `Current local date/time: ${nowIso}
User role: ${userRole}

Analyze these pending tasks and rank them from 1 (complete first) to ${pendingTasks.length}.
Evaluate deadline urgency (especially OVERDUE tasks), importance/impact from description, and estimated duration.
Assign each task an Eisenhower quadrant ("Do First", "Schedule", "Delegate", or "Later") and a recommendedPriority ("high", "medium", or "low").
Keep each reason concise (under 240 characters) and specific to that task's deadline and duration.

Tasks:
${formatTasksForPrompt(pendingTasks, nowIso)}`;

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: LIFEFLOW_SYSTEM_PROMPT,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: PRIORITY_ANALYSIS_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('Gemini returned an empty priority analysis.');
    }
    const result = JSON.parse(rawText);
    res.json(result);
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Intelligent Schedule Generation Endpoint
app.post('/api/ai/generate-schedule', async (req: Request, res: Response) => {
  const parsedReq = ScheduleRequestSchema.safeParse(req.body);
  if (!parsedReq.success) {
    res.status(400).json({ error: 'Invalid schedule generation parameters.' });
    return;
  }

  try {
    const result = await generateScheduleWithGemini({
      ...parsedReq.data,
      tasks: parsedReq.data.tasks as TaskItem[],
    });
    res.json(result);
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Adaptive Rescheduling Endpoint
app.post('/api/ai/reschedule', async (req: Request, res: Response) => {
  const parsedReq = RescheduleRequestSchema.safeParse(req.body);
  if (!parsedReq.success) {
    res.status(400).json({ error: 'Invalid rescheduling request parameters.' });
    return;
  }

  const {
    tasks,
    currentBlocks,
    missedTaskIds,
    missedTaskTitles,
    nowIso,
    startTime,
    endTime,
    breakMinutes,
    reasonNote,
    userRole,
  } = parsedReq.data;

  const pendingTasks = tasks.filter((t) => t.status === 'pending') as TaskItem[];
  if (pendingTasks.length === 0) {
    res.json({
      summary: 'No pending tasks remain to reschedule.',
      reasoning: 'Every task is already completed or your task list is empty.',
      startTime,
      endTime,
      blocks: [],
      unscheduledTasks: [],
      missedTaskTitle: missedTaskTitles.join(', ').slice(0, 160),
      changes: [],
    } satisfies RescheduleResult);
    return;
  }

  const effectiveEnd = computeWindowEnd(startTime, endTime, 0);

  try {
    const ai = getGeminiClient();
    const missedLabel = missedTaskTitles.join(', ') || missedTaskIds.join(', ') || 'Unfinished task';
    const currentPlanText = currentBlocks.length
      ? currentBlocks
          .map(
            (b) =>
              `- ${b.startTime}-${b.endTime} | ${b.title} (${b.durationMinutes} min, id: ${b.taskId || 'break'})`,
          )
          .join('\n')
      : 'No prior schedule blocks saved.';

    const prompt = `Current local date/time: ${nowIso}
User role: ${userRole}
Remaining schedule window: ${startTime} to ${effectiveEnd}
Break buffer preference: ${breakMinutes} minutes
Missed / Unfinished task(s): ${missedLabel}
${reasonNote ? `Context from user: ${reasonNote}` : ''}

Previous Schedule:
${currentPlanText}

All Current Pending & Overdue Tasks:
${formatTasksForPrompt(pendingTasks, nowIso)}

Adaptively rebuild the schedule for ${startTime}-${effectiveEnd}:
1. Re-insert the missed task(s) if they remain urgent or have near deadlines, without pushing out higher-risk upcoming deadlines.
2. Explicitly explain every major change in the "changes" array (title, change, reason).
3. Ensure zero overlapping time blocks. Place tasks that genuinely cannot fit into unscheduledTasks with an honest reason.`;

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: LIFEFLOW_SYSTEM_PROMPT,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: RESCHEDULE_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('Gemini returned an empty rescheduling plan.');
    }
    const parsed = JSON.parse(rawText) as {
      summary: string;
      reasoning: string;
      blocks: ScheduleBlock[];
      unscheduledTasks: Array<{ taskId: string; title: string; reason: string }>;
      changes: Array<{ title: string; change: string; reason: string }>;
    };

    const cleanBlocks = resolveScheduleOverlaps(parsed.blocks ?? [], startTime, effectiveEnd);
    res.json({
      summary: String(parsed.summary || '').slice(0, 600),
      reasoning: String(parsed.reasoning || '').slice(0, 1200),
      startTime,
      endTime: effectiveEnd,
      blocks: cleanBlocks,
      unscheduledTasks: Array.isArray(parsed.unscheduledTasks) ? parsed.unscheduledTasks : [],
      missedTaskTitle: missedLabel.slice(0, 160),
      changes: Array.isArray(parsed.changes) ? parsed.changes : [],
    } satisfies RescheduleResult);
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// AI Assistant Chat Endpoint with Function Calling (True Agent Behavior)
app.post('/api/ai/chat', async (req: Request, res: Response) => {
  const parsedReq = ChatRequestSchema.safeParse(req.body);
  if (!parsedReq.success) {
    res.status(400).json({ error: 'Invalid assistant chat request.' });
    return;
  }

  const {
    message,
    history,
    tasks,
    nowIso,
    defaultStartTime,
    defaultEndTime,
    breakMinutes,
    userRole,
  } = parsedReq.data;

  const typedTasks = tasks as TaskItem[];
  const nowMs = new Date(nowIso).getTime();
  const traceSteps: AgentTraceStep[] = [];
  const proposedActions: ProposedAction[] = [];

  traceSteps.push({
    step: '1. Receive & Load Context',
    detail: `Loaded ${typedTasks.length} real tasks for role "${userRole}" at ${nowIso.slice(0, 16)}.`,
  });

  try {
    const ai = getGeminiClient();
    const recentHistoryText = history
      .slice(-8)
      .map((h) => `${h.role === 'user' ? 'User' : 'LifeFlow AI'}: ${h.content}`)
      .join('\n');

    const contextualPrompt = `Current local date/time: ${nowIso}
User role: ${userRole}
Default workday window: ${defaultStartTime} to ${defaultEndTime} (break buffer: ${breakMinutes} min)

Current Real Task List:
${formatTasksForPrompt(typedTasks, nowIso)}

${recentHistoryText ? `Recent Conversation:\n${recentHistoryText}\n` : ''}
User Request: "${message}"

Instructions:
- Use the provided tools when helpful (e.g., query_tasks to inspect overdue/pending tasks, build_schedule_proposal for organizing/time-constrained/rescheduling requests, or create_task/update_task_status/update_task_priority/delete_task when the user requests changes).
- Never invent tasks that are not in the list above.`;

    const turn1 = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: LIFEFLOW_SYSTEM_PROMPT,
      input: contextualPrompt,
      tools: AGENT_TOOLS,
      store: false,
    });

    const functionCalls = (turn1.steps ?? []).filter(
      (step): step is Extract<typeof step, { type: 'function_call' }> =>
        step.type === 'function_call',
    );

    if (functionCalls.length === 0) {
      traceSteps.push({
        step: '2. Direct Reasoning',
        detail: 'Answered directly using task context without modifying records.',
      });
      res.json({
        reply:
          turn1.output_text?.trim() ||
          'I reviewed your tasks, but could not generate a clear reply. Please try rephrasing your request.',
        traceSteps,
        proposedActions,
      });
      return;
    }

    const resultSteps = [];
    for (const call of functionCalls) {
      const args = (call.arguments ?? {}) as Record<string, unknown>;
      let output: Record<string, unknown> = {};

      if (call.name === 'query_tasks') {
        const filter = String(args.filter || 'all');
        const scope = String(args.scope || 'all');
        const matched = typedTasks.filter((t) => {
          if (scope !== 'all' && t.scope !== scope) return false;
          const dueMs = new Date(t.deadline).getTime();
          const isOverdue = t.status === 'pending' && Number.isFinite(dueMs) && dueMs < nowMs;
          if (filter === 'pending') return t.status === 'pending';
          if (filter === 'completed') return t.status === 'completed';
          if (filter === 'overdue') return isOverdue;
          return true;
        });
        traceSteps.push({
          step: 'Tool: query_tasks',
          detail: `Filtered filter="${filter}", scope="${scope}" -> found ${matched.length} task(s).`,
        });
        output = {
          count: matched.length,
          tasks: matched.map((t) => ({
            id: t.id,
            title: t.title,
            status: t.status,
            priority: t.priority,
            scope: t.scope,
            category: t.category,
            deadline: t.deadline,
            estimatedMinutes: t.estimatedMinutes,
            isOverdue:
              t.status === 'pending' &&
              Number.isFinite(new Date(t.deadline).getTime()) &&
              new Date(t.deadline).getTime() < nowMs,
          })),
        };
      } else if (call.name === 'create_task') {
        const rawDeadline = String(args.deadline || '').slice(0, 16);
        const safeDeadline = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(rawDeadline)
          ? rawDeadline
          : `${nowIso.slice(0, 10)}T17:00`;
        const validScope = args.scope === 'professional' ? 'professional' : 'personal';
        const validCategories = [
          'Work',
          'Study',
          'Project',
          'Health',
          'Finance',
          'Home',
          'Errands',
          'Personal',
        ];
        const validCategory = validCategories.includes(String(args.category))
          ? (String(args.category) as TaskItem['category'])
          : 'Personal';
        const validPriority =
          args.priority === 'high' || args.priority === 'low' ? args.priority : 'medium';
        const safeMinutes = Math.max(
          5,
          Math.min(720, Math.round(Number(args.estimatedMinutes) || 30)),
        );
        const title = String(args.title || 'New Task').trim().slice(0, 120);

        proposedActions.push({
          id: `act-${Date.now()}-${proposedActions.length}`,
          type: 'create_task',
          label: `Create task: "${title}"`,
          payload: {
            title,
            description: String(args.description || '').slice(0, 1000),
            scope: validScope,
            category: validCategory,
            deadline: safeDeadline,
            estimatedMinutes: safeMinutes,
            priority: validPriority,
          },
        });
        traceSteps.push({
          step: 'Tool: create_task (Proposed)',
          detail: `Prepared "${title}" (${validPriority}, ${safeMinutes}m, due ${safeDeadline}) for user confirmation.`,
        });
        output = {
          status: 'proposed_for_user_confirmation',
          message: `Task "${title}" is queued for user confirmation before saving.`,
        };
      } else if (call.name === 'update_task_status') {
        const taskId = String(args.taskId || '');
        const found = typedTasks.find((t) => t.id === taskId);
        const status = args.status === 'completed' ? 'completed' : 'pending';
        if (found) {
          proposedActions.push({
            id: `act-${Date.now()}-${proposedActions.length}`,
            type: 'update_task_status',
            label: `Mark "${found.title}" as ${status}`,
            taskId: found.id,
            taskTitle: found.title,
            status,
          });
          traceSteps.push({
            step: 'Tool: update_task_status (Proposed)',
            detail: `Queued status change for "${found.title}" -> ${status}.`,
          });
          output = {
            status: 'proposed_for_user_confirmation',
            taskTitle: found.title,
            newStatus: status,
          };
        } else {
          output = { error: `Task ID "${taskId}" not found in user task list.` };
        }
      } else if (call.name === 'update_task_priority') {
        const taskId = String(args.taskId || '');
        const found = typedTasks.find((t) => t.id === taskId);
        const priority =
          args.priority === 'high' || args.priority === 'low' ? args.priority : 'medium';
        const reason = String(args.reason || '').slice(0, 350);
        if (found) {
          proposedActions.push({
            id: `act-${Date.now()}-${proposedActions.length}`,
            type: 'update_task_priority',
            label: `Set "${found.title}" priority to ${priority}`,
            taskId: found.id,
            taskTitle: found.title,
            priority,
            reason,
          });
          traceSteps.push({
            step: 'Tool: update_task_priority (Proposed)',
            detail: `Queued priority change for "${found.title}" -> ${priority}.`,
          });
          output = {
            status: 'proposed_for_user_confirmation',
            taskTitle: found.title,
            priority,
            reason,
          };
        } else {
          output = { error: `Task ID "${taskId}" not found in user task list.` };
        }
      } else if (call.name === 'delete_task') {
        const taskId = String(args.taskId || '');
        const found = typedTasks.find((t) => t.id === taskId);
        if (found) {
          proposedActions.push({
            id: `act-${Date.now()}-${proposedActions.length}`,
            type: 'delete_task',
            label: `Delete task: "${found.title}"`,
            taskId: found.id,
            taskTitle: found.title,
          });
          traceSteps.push({
            step: 'Tool: delete_task (Proposed)',
            detail: `Queued deletion of "${found.title}" for user confirmation.`,
          });
          output = {
            status: 'proposed_for_user_confirmation',
            taskTitle: found.title,
          };
        } else {
          output = { error: `Task ID "${taskId}" not found in user task list.` };
        }
      } else if (call.name === 'build_schedule_proposal') {
        const availableHours = Math.max(0, Math.min(18, Number(args.availableHours) || 0));
        const focusNote = String(args.focusNote || '');
        const schedule = await generateScheduleWithGemini({
          tasks: typedTasks,
          nowIso,
          startTime: defaultStartTime,
          endTime: defaultEndTime,
          breakMinutes,
          availableHours,
          userRole,
          focusNote,
        });
        if (schedule.blocks.length > 0) {
          proposedActions.push({
            id: `act-${Date.now()}-${proposedActions.length}`,
            type: 'apply_schedule',
            label: `Save proposed schedule (${schedule.startTime}–${schedule.endTime}, ${schedule.blocks.filter((b) => !b.isBreak).length} task blocks)`,
            schedule,
          });
        }
        traceSteps.push({
          step: 'Tool: build_schedule_proposal',
          detail: `Generated ${schedule.blocks.length} conflict-free blocks (${schedule.startTime}–${schedule.endTime}); ${schedule.unscheduledTasks.length} deferred.`,
        });
        output = {
          summary: schedule.summary,
          reasoning: schedule.reasoning,
          window: `${schedule.startTime} to ${schedule.endTime}`,
          blocks: schedule.blocks.map((b) => ({
            time: `${b.startTime}-${b.endTime}`,
            title: b.title,
            durationMinutes: b.durationMinutes,
            isBreak: b.isBreak,
          })),
          unscheduledTasks: schedule.unscheduledTasks,
        };
      } else {
        output = { error: `Unknown tool: ${call.name}` };
      }

      resultSteps.push({
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(output),
      });
    }

    // Stateless Turn 2 replay (store: false)
    const turn2 = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: LIFEFLOW_SYSTEM_PROMPT,
      tools: AGENT_TOOLS,
      store: false,
      input: [
        { type: 'user_input', content: [{ type: 'text', text: contextualPrompt }] },
        ...(turn1.steps ?? []),
        ...resultSteps,
      ],
    });

    traceSteps.push({
      step: 'Final Response',
      detail:
        proposedActions.length > 0
          ? `Prepared ${proposedActions.length} confirmation action card(s) and explained decision.`
          : 'Returned grounded task answer with zero pending mutations.',
    });

    res.json({
      reply:
        turn2.output_text?.trim() ||
        'I finished analyzing your request. Please review any proposed actions below.',
      traceSteps,
      proposedActions,
    });
  } catch (error) {
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Mount Vite in dev or serve static dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const PORT = Number(process.env.PORT) || 3000;

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LifeFlow AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
