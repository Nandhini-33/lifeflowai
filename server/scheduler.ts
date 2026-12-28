import type { ScheduleBlock } from '../src/types/lifeflow.ts';

/**
 * Converts "HH:mm" into total minutes from midnight (e.g., "09:30" -> 570).
 */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/**
 * Converts total minutes from midnight back into "HH:mm", clamped to 00:00-23:59.
 */
export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Deterministic post-processor that guarantees no two schedule blocks overlap.
 * Even if an LLM suggests an overlapping start time, this function snaps the
 * next block cleanly forward and keeps duration bounds valid for Firestore rules.
 */
export function resolveScheduleOverlaps(
  rawBlocks: ScheduleBlock[],
  windowStart: string,
  windowEnd: string,
): ScheduleBlock[] {
  const startBound = timeToMinutes(windowStart);
  const endBound = timeToMinutes(windowEnd);
  const sorted = [...rawBlocks].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
  );

  const result: ScheduleBlock[] = [];
  let cursor = startBound;

  for (let i = 0; i < sorted.length && result.length < 30; i++) {
    const block = sorted[i];
    const requestedStart = timeToMinutes(block.startTime);
    const safeDuration = Math.max(5, Math.min(720, Math.round(block.durationMinutes || 30)));
    const actualStart = Math.max(cursor, requestedStart);
    const actualEnd = actualStart + safeDuration;

    // Skip blocks that cannot fit before the end of the day window
    if (actualStart >= endBound || actualEnd > 23 * 60 + 59) {
      continue;
    }

    const clampedEnd = Math.min(actualEnd, endBound);
    const clampedDuration = clampedEnd - actualStart;
    if (clampedDuration < 5) {
      continue;
    }

    result.push({
      id: (block.id || `block-${i + 1}`).replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 80),
      taskId: String(block.taskId || '').slice(0, 128),
      title: String(block.title || 'Scheduled Task').trim().slice(0, 120) || 'Scheduled Task',
      startTime: minutesToTime(actualStart),
      endTime: minutesToTime(clampedEnd),
      durationMinutes: clampedDuration,
      priority:
        block.priority === 'high' ||
        block.priority === 'medium' ||
        block.priority === 'low' ||
        block.priority === 'break'
          ? block.priority
          : 'medium',
      category: String(block.category || 'General').slice(0, 40),
      reason: String(block.reason || '').slice(0, 400),
      isBreak: Boolean(block.isBreak),
    });

    cursor = clampedEnd;
  }

  return result;
}
