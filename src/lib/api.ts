import type {
  ChatApiResponse,
  PriorityAnalysisResult,
  RescheduleResult,
  ScheduleBlock,
  ScheduleGenerationResult,
  SystemInfoResponse,
  TaskItem,
} from '../types/lifeflow';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (data as { error?: string }).error || `Request failed with status ${res.status}.`,
    );
  }
  return data as T;
}

export function fetchPriorityAnalysis(
  tasks: TaskItem[],
  userRole: string,
): Promise<PriorityAnalysisResult> {
  return postJson<PriorityAnalysisResult>('/api/ai/analyze-priorities', {
    tasks,
    nowIso: new Date().toISOString(),
    userRole,
  });
}

export function fetchGeneratedSchedule(params: {
  tasks: TaskItem[];
  startTime: string;
  endTime: string;
  breakMinutes: number;
  availableHours: number;
  userRole: string;
  focusNote?: string;
}): Promise<ScheduleGenerationResult> {
  return postJson<ScheduleGenerationResult>('/api/ai/generate-schedule', {
    ...params,
    nowIso: new Date().toISOString(),
  });
}

export function fetchAdaptiveReschedule(params: {
  tasks: TaskItem[];
  currentBlocks: ScheduleBlock[];
  missedTaskIds: string[];
  missedTaskTitles: string[];
  startTime: string;
  endTime: string;
  breakMinutes: number;
  reasonNote: string;
  userRole: string;
}): Promise<RescheduleResult> {
  return postJson<RescheduleResult>('/api/ai/reschedule', {
    ...params,
    nowIso: new Date().toISOString(),
  });
}

export function sendAgentChat(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  tasks: TaskItem[];
  defaultStartTime: string;
  defaultEndTime: string;
  breakMinutes: number;
  userRole: string;
}): Promise<ChatApiResponse> {
  return postJson<ChatApiResponse>('/api/ai/chat', {
    ...params,
    nowIso: new Date().toISOString(),
  });
}

export async function fetchSystemInfo(): Promise<SystemInfoResponse> {
  const res = await fetch('/api/ai/system-info');
  if (!res.ok) {
    throw new Error('Unable to load system prompt details.');
  }
  return (await res.json()) as SystemInfoResponse;
}
