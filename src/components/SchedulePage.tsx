import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  DailySchedule,
  RescheduleResult,
  ScheduleBlock,
  TaskItem,
  UnscheduledTaskNote,
  UserProfile,
} from '../types/lifeflow';
import { fetchAdaptiveReschedule, fetchGeneratedSchedule } from '../lib/api';
import {
  findScheduleOverlaps,
  formatDeadlineLabel,
  getTodayDateKey,
  hhmmToMinutes,
} from '../lib/taskUtils';

interface SchedulePageProps {
  tasks: TaskItem[];
  profile: UserProfile;
  todaySchedule: DailySchedule | null;
  onSaveSchedule: (data: {
    startTime: string;
    endTime: string;
    summary: string;
    reasoning: string;
    missedTaskTitle: string;
    blocks: ScheduleBlock[];
  }) => Promise<void>;
}

export function SchedulePage({
  tasks,
  profile,
  todaySchedule,
  onSaveSchedule,
}: SchedulePageProps) {
  const [startTime, setStartTime] = useState(profile.defaultStartTime || '09:00');
  const [endTime, setEndTime] = useState(profile.defaultEndTime || '18:00');
  const [availableHours, setAvailableHours] = useState<string>('');
  const [focusNote, setFocusNote] = useState('');

  const [draftBlocks, setDraftBlocks] = useState<ScheduleBlock[]>([]);
  const [draftSummary, setDraftSummary] = useState('');
  const [draftReasoning, setDraftReasoning] = useState('');
  const [draftMissedTitle, setDraftMissedTitle] = useState('');
  const [unscheduled, setUnscheduled] = useState<UnscheduledTaskNote[]>([]);
  const [changes, setChanges] = useState<RescheduleResult['changes']>([]);
  const [dirty, setDirty] = useState(false);

  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [rescheduleStart, setRescheduleStart] = useState(() => {
    const now = new Date();
    const roundedMin = Math.ceil(now.getMinutes() / 15) * 15;
    const d = new Date(now);
    d.setMinutes(roundedMin, 0, 0);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [rescheduleNote, setRescheduleNote] = useState('');

  const [generating, setGenerating] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const pendingTasks = tasks.filter((t) => t.status === 'pending');

  useEffect(() => {
    if (!todaySchedule || dirty) return;
    setDraftBlocks(todaySchedule.blocks);
    setDraftSummary(todaySchedule.summary);
    setDraftReasoning(todaySchedule.reasoning);
    setDraftMissedTitle(todaySchedule.missedTaskTitle);
    setStartTime(todaySchedule.startTime);
    setEndTime(todaySchedule.endTime);
  }, [todaySchedule, dirty]);

  const overlaps = findScheduleOverlaps(draftBlocks);

  async function handleGenerate() {
    setError('');
    setNotice('');
    if (pendingTasks.length === 0) {
      setError('Add at least one pending task before generating a schedule.');
      return;
    }
    const hrs = Number(availableHours);
    if (availableHours && (!Number.isFinite(hrs) || hrs <= 0 || hrs > 18)) {
      setError('Available hours must be between 0.5 and 18 (or leave blank for full window).');
      return;
    }

    setGenerating(true);
    try {
      const result = await fetchGeneratedSchedule({
        tasks,
        startTime,
        endTime,
        breakMinutes: profile.breakMinutes,
        availableHours: availableHours ? hrs : 0,
        userRole: profile.userRole,
        focusNote,
      });
      setDraftBlocks(result.blocks);
      setDraftSummary(result.summary);
      setDraftReasoning(result.reasoning);
      setDraftMissedTitle('');
      setUnscheduled(result.unscheduledTasks);
      setChanges([]);
      setDirty(true);
      setNotice('New schedule generated. Review or edit blocks, then click Save Schedule.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate schedule.');
    } finally {
      setGenerating(false);
    }
  }

  function toggleMissed(taskId: string) {
    setMissedIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId],
    );
  }

  async function handleAdaptiveReschedule() {
    setError('');
    setNotice('');
    if (missedIds.length === 0) {
      setError('Select at least one missed task so the AI can rebuild your plan.');
      return;
    }
    const missedTitles = missedIds
      .map((id) => tasks.find((t) => t.id === id)?.title || '')
      .filter(Boolean);

    setRescheduling(true);
    try {
      const result = await fetchAdaptiveReschedule({
        tasks,
        currentBlocks: draftBlocks,
        missedTaskIds: missedIds,
        missedTaskTitles: missedTitles,
        startTime: rescheduleStart,
        endTime,
        breakMinutes: profile.breakMinutes,
        reasonNote: rescheduleNote,
        userRole: profile.userRole,
      });
      setDraftBlocks(result.blocks);
      setDraftSummary(result.summary);
      setDraftReasoning(result.reasoning);
      setDraftMissedTitle(result.missedTaskTitle);
      setUnscheduled(result.unscheduledTasks);
      setChanges(result.changes);
      setStartTime(result.startTime);
      setEndTime(result.endTime);
      setDirty(true);
      setNotice('Revised schedule ready. Review the explanations below and click Save Schedule.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reschedule tasks.');
    } finally {
      setRescheduling(false);
    }
  }

  function updateBlockTime(index: number, field: 'startTime' | 'endTime', value: string) {
    setDraftBlocks((prev) => {
      const next = [...prev];
      const item = { ...next[index], [field]: value };
      const dur = hhmmToMinutes(item.endTime) - hhmmToMinutes(item.startTime);
      if (dur >= 5 && dur <= 720) {
        item.durationMinutes = dur;
      }
      next[index] = item;
      return next;
    });
    setDirty(true);
  }

  function moveBlock(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= draftBlocks.length) return;
    setDraftBlocks((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
    setDirty(true);
  }

  function removeBlock(index: number) {
    setDraftBlocks((prev) => prev.filter((_, idx) => idx !== index));
    setDirty(true);
  }

  async function handleSave() {
    setError('');
    setNotice('');
    if (overlaps.length > 0) {
      setError('Fix the overlapping time blocks before saving your schedule.');
      return;
    }
    setSaving(true);
    try {
      await onSaveSchedule({
        startTime,
        endTime,
        summary: draftSummary,
        reasoning: draftReasoning,
        missedTaskTitle: draftMissedTitle,
        blocks: draftBlocks,
      });
      setDirty(false);
      setNotice(`Schedule saved for ${getTodayDateKey()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save schedule.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Configuration Split: Generate vs Adaptive Reschedule */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Generate Daily Schedule */}
        <section className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Generate Daily Schedule</h2>
              <p className="text-xs text-[#64748B]">
                Builds a non-overlapping plan from your {pendingTasks.length} pending task(s) using
                deadlines, priority, and duration.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="sched-start" className="block text-xs font-medium text-[#334155] mb-1">
                  Start time
                </label>
                <input
                  id="sched-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="sched-end" className="block text-xs font-medium text-[#334155] mb-1">
                  End time
                </label>
                <input
                  id="sched-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="sched-hours" className="block text-xs font-medium text-[#334155] mb-1">
                  Max hours (optional)
                </label>
                <input
                  id="sched-hours"
                  type="number"
                  min={0.5}
                  max={18}
                  step={0.5}
                  value={availableHours}
                  onChange={(e) => setAvailableHours(e.target.value)}
                  placeholder="e.g., 3"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sched-note" className="block text-xs font-medium text-[#334155] mb-1">
                Focus constraint (optional)
              </label>
              <input
                id="sched-note"
                type="text"
                maxLength={300}
                value={focusNote}
                onChange={(e) => setFocusNote(e.target.value)}
                placeholder="e.g., Deep focus work before lunch, keep errands for late afternoon"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || pendingTasks.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarClock className="w-4 h-4" />}
              {generating ? 'Generating Plan...' : 'Generate AI Schedule'}
            </button>
          </div>
        </section>

        {/* Adaptive Rescheduling */}
        <section className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Adaptive Rescheduling</h2>
              <p className="text-xs text-[#64748B]">
                Missed a block? Select which task(s) you could not finish to revise the rest of your day.
              </p>
            </div>

            <div className="max-h-36 overflow-y-auto divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-lg">
              {pendingTasks.length === 0 ? (
                <p className="p-3 text-xs text-[#64748B]">No pending tasks to reschedule.</p>
              ) : (
                pendingTasks.map((task) => {
                  const selected = missedIds.includes(task.id);
                  return (
                    <label
                      key={task.id}
                      className="flex items-start gap-2.5 px-3 py-2 text-xs hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleMissed(task.id)}
                        className="mt-0.5 rounded border-[#CBD5E1] text-[#1D4ED8]"
                      />
                      <span className="min-w-0">
                        <span className="font-medium text-[#0F172A] block truncate">{task.title}</span>
                        <span className="text-[#64748B]">Due {formatDeadlineLabel(task.deadline)}</span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="resched-start" className="block text-xs font-medium text-[#334155] mb-1">
                  Restart from
                </label>
                <input
                  id="resched-start"
                  type="time"
                  value={rescheduleStart}
                  onChange={(e) => setRescheduleStart(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="resched-note" className="block text-xs font-medium text-[#334155] mb-1">
                  Reason (optional)
                </label>
                <input
                  id="resched-note"
                  type="text"
                  maxLength={200}
                  value={rescheduleNote}
                  onChange={(e) => setRescheduleNote(e.target.value)}
                  placeholder="e.g., Meeting ran late"
                  className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAdaptiveReschedule}
            disabled={rescheduling || missedIds.length === 0}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-[#0F172A] bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg hover:bg-[#E2E8F0] disabled:opacity-50 cursor-pointer"
          >
            {rescheduling ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            {rescheduling ? 'Rebuilding Schedule...' : 'Reschedule Around Missed Task'}
          </button>
        </section>
      </div>

      {/* Feedback messages */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-[#B91C1C] text-sm rounded-xl px-4 py-3">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] text-sm rounded-xl px-4 py-3 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* Overlap warning banner */}
      {overlaps.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center gap-2 text-[#B45309] text-sm font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Schedule overlap detected
          </div>
          <ul className="list-disc pl-5 text-xs text-[#92400E] space-y-0.5">
            {overlaps.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Explanation of Adaptive Changes */}
      {changes.length > 0 && (
        <section className="bg-white border border-[#BFDBFE] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Why your schedule changed {draftMissedTitle ? `(Missed: ${draftMissedTitle})` : ''}
          </h3>
          <div className="divide-y divide-[#F1F5F9]">
            {changes.map((ch, idx) => (
              <div key={idx} className="py-2 text-xs space-y-0.5">
                <p className="font-semibold text-[#0F172A]">
                  {ch.title} <span className="font-normal text-[#1D4ED8]">— {ch.change}</span>
                </p>
                <p className="text-[#475569]">{ch.reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Editable Timeline */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="p-5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Daily Plan ({getTodayDateKey()})
            </h2>
            <p className="text-xs text-[#64748B]">
              {draftSummary || 'Adjust times directly below or ask Gemini to optimize your day.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || overlaps.length > 0 || (!dirty && draftBlocks.length === 0)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Saving...' : dirty ? 'Save Schedule' : 'Saved'}
          </button>
        </div>

        {draftBlocks.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <CalendarClock className="w-8 h-8 text-[#94A3B8] mx-auto" />
            <p className="text-sm font-medium text-[#0F172A]">No time blocks yet</p>
            <p className="text-xs text-[#64748B]">
              Use &ldquo;Generate AI Schedule&rdquo; above to organize your pending tasks.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {draftBlocks.map((block, index) => (
              <div
                key={`${block.id}-${index}`}
                className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  block.isBreak ? 'bg-[#F8FAFC]' : 'bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    type="time"
                    aria-label={`Start time for ${block.title}`}
                    value={block.startTime}
                    onChange={(e) => updateBlockTime(index, 'startTime', e.target.value)}
                    className="px-2 py-1 text-xs font-mono tabular-nums border border-[#CBD5E1] rounded-md bg-white"
                  />
                  <span className="text-xs text-[#94A3B8]">to</span>
                  <input
                    type="time"
                    aria-label={`End time for ${block.title}`}
                    value={block.endTime}
                    onChange={(e) => updateBlockTime(index, 'endTime', e.target.value)}
                    className="px-2 py-1 text-xs font-mono tabular-nums border border-[#CBD5E1] rounded-md bg-white"
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <p
                    className={`text-sm ${
                      block.isBreak ? 'text-[#64748B] italic' : 'font-semibold text-[#0F172A]'
                    }`}
                  >
                    {block.title}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    <span className="font-mono tabular-nums">{block.durationMinutes} min</span> ·{' '}
                    {block.category} ·{' '}
                    <span className="capitalize">{block.priority}</span>
                    {block.reason ? ` — ${block.reason}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveBlock(index, -1)}
                    disabled={index === 0}
                    aria-label="Move block earlier"
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveBlock(index, 1)}
                    disabled={index === draftBlocks.length - 1}
                    aria-label="Move block later"
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBlock(index)}
                    aria-label={`Remove ${block.title}`}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#B91C1C] hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {draftReasoning && (
          <div className="px-5 py-4 bg-[#F8FAFC] border-t border-[#E2E8F0] space-y-1">
            <p className="text-xs font-semibold text-[#334155]">AI Scheduling Rationale</p>
            <p className="text-xs text-[#475569] leading-relaxed">{draftReasoning}</p>
          </div>
        )}
      </section>

      {/* Deferred / Unscheduled Tasks */}
      {unscheduled.length > 0 && (
        <section className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Deferred Beyond This Window ({unscheduled.length})
          </h3>
          <div className="divide-y divide-[#F1F5F9]">
            {unscheduled.map((item, idx) => (
              <div key={`${item.taskId}-${idx}`} className="py-2 text-xs">
                <span className="font-medium text-[#0F172A]">{item.title}</span>
                <span className="text-[#64748B]"> — {item.reason}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
