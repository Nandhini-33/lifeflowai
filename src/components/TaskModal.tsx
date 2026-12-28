import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  TASK_SCOPES,
  type TaskCategory,
  type TaskFormInput,
  type TaskItem,
  type TaskPriority,
  type TaskScope,
} from '../types/lifeflow';
import { getDefaultDeadline, validateTaskInput } from '../lib/taskUtils';

interface TaskModalProps {
  open: boolean;
  editingTask: TaskItem | null;
  onClose: () => void;
  onSave: (input: TaskFormInput, taskId?: string) => Promise<void>;
}

export function TaskModal({ open, editingTask, onClose, onSave }: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<TaskScope>('professional');
  const [category, setCategory] = useState<TaskCategory>('Work');
  const [deadline, setDeadline] = useState(getDefaultDeadline(4));
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [allowPastDeadline, setAllowPastDeadline] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setScope(editingTask.scope);
      setCategory(editingTask.category);
      setDeadline(editingTask.deadline);
      setEstimatedMinutes(editingTask.estimatedMinutes);
      setPriority(editingTask.priority);
      setAllowPastDeadline(true);
    } else {
      setTitle('');
      setDescription('');
      setScope('professional');
      setCategory('Work');
      setDeadline(getDefaultDeadline(4));
      setEstimatedMinutes(45);
      setPriority('medium');
      setAllowPastDeadline(false);
    }
    setErrors({});
    setSubmitError('');
  }, [open, editingTask]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const input: TaskFormInput = {
      title,
      description,
      scope,
      category,
      deadline,
      estimatedMinutes: Number(estimatedMinutes),
      priority,
    };

    const validationErrors = validateTaskInput(input, !allowPastDeadline);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setSubmitError('');
    setSaving(true);
    try {
      await onSave(input, editingTask?.id);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 id="task-modal-title" className="text-lg font-semibold text-[#0F172A]">
            {editingTask ? 'Edit Task' : 'New Task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="task-title" className="block text-xs font-medium text-[#334155] mb-1">
              Task title *
            </label>
            <input
              id="task-title"
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Finish quarterly report presentation"
              className="w-full px-3 py-2 text-sm text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
            {errors.title && <p className="text-xs text-[#B91C1C] mt-1">{errors.title}</p>}
          </div>

          <div>
            <label htmlFor="task-desc" className="block text-xs font-medium text-[#334155] mb-1">
              Description
            </label>
            <textarea
              id="task-desc"
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add details, links, or notes so the AI can assess importance accurately."
              className="w-full px-3 py-2 text-sm text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
            {errors.description && (
              <p className="text-xs text-[#B91C1C] mt-1">{errors.description}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-scope" className="block text-xs font-medium text-[#334155] mb-1">
                Scope
              </label>
              <select
                id="task-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as TaskScope)}
                className="w-full px-3 py-2 text-sm text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] capitalize"
              >
                {TASK_SCOPES.map((s) => (
                  <option key={s} value={s}>
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-cat" className="block text-xs font-medium text-[#334155] mb-1">
                Category
              </label>
              <select
                id="task-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
                className="w-full px-3 py-2 text-sm text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              >
                {TASK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-deadline" className="block text-xs font-medium text-[#334155] mb-1">
                Deadline *
              </label>
              <input
                id="task-deadline"
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />
              {errors.deadline && <p className="text-xs text-[#B91C1C] mt-1">{errors.deadline}</p>}
            </div>

            <div>
              <label htmlFor="task-duration" className="block text-xs font-medium text-[#334155] mb-1">
                Estimated duration (min) *
              </label>
              <input
                id="task-duration"
                type="number"
                min={5}
                max={720}
                step={5}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />
              {errors.estimatedMinutes && (
                <p className="text-xs text-[#B91C1C] mt-1">{errors.estimatedMinutes}</p>
              )}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
            <input
              type="checkbox"
              checked={allowPastDeadline}
              onChange={(e) => setAllowPastDeadline(e.target.checked)}
              className="rounded border-[#CBD5E1] text-[#1D4ED8]"
            />
            Allow past deadline (useful when logging an already overdue task)
          </label>

          <div>
            <span className="block text-xs font-medium text-[#334155] mb-1.5">Priority</span>
            <div className="grid grid-cols-3 gap-2">
              {TASK_PRIORITIES.map((p) => {
                const active = priority === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`py-2 text-xs font-medium rounded-lg border transition-colors capitalize cursor-pointer ${
                      active
                        ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                        : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          {submitError && (
            <p className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {submitError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#475569] bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : editingTask ? 'Save Changes' : 'Add Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
