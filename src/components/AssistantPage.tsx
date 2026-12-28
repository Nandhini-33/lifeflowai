import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AgentTraceStep,
  ChatMessageItem,
  ProposedAction,
  TaskItem,
  UserProfile,
} from '../types/lifeflow';
import { sendAgentChat } from '../lib/api';

interface AssistantPageProps {
  tasks: TaskItem[];
  profile: UserProfile;
  messages: ChatMessageItem[];
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onPersistChatPair: (
    userText: string,
    assistantText: string,
    traceSummary: string,
  ) => Promise<void>;
  onClearChat: () => Promise<void>;
  onExecuteProposedAction: (action: ProposedAction) => Promise<void>;
}

const QUICK_PROMPTS = [
  'Organise my tasks for today.',
  'Which task should I complete first?',
  'I have only three hours available. Arrange my tasks.',
  'Reschedule my unfinished tasks.',
  'Show my overdue tasks.',
];

interface LocalTurnMeta {
  proposedActions: ProposedAction[];
  traceSteps: AgentTraceStep[];
}

export function AssistantPage({
  tasks,
  profile,
  messages,
  pendingPrompt,
  onConsumePendingPrompt,
  onPersistChatPair,
  onClearChat,
  onExecuteProposedAction,
}: AssistantPageProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [metaByIndex, setMetaByIndex] = useState<Record<string, LocalTurnMeta>>({});
  const [actionState, setActionState] = useState<Record<string, 'done' | 'dismissed' | 'running'>>({});
  const [expandedTraceKey, setExpandedTraceKey] = useState<string | null>(null);
  const [liveProposalTurns, setLiveProposalTurns] = useState<
    Array<{ id: string; reply: string; traceSteps: AgentTraceStep[]; proposedActions: ProposedAction[] }>
  >([]);

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading, liveProposalTurns.length]);

  useEffect(() => {
    if (pendingPrompt) {
      setInput(pendingPrompt);
      onConsumePendingPrompt();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  async function submitPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setError('');
    setInput('');
    setLoading(true);
    try {
      const history = messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await sendAgentChat({
        message: trimmed,
        history,
        tasks,
        defaultStartTime: profile.defaultStartTime,
        defaultEndTime: profile.defaultEndTime,
        breakMinutes: profile.breakMinutes,
        userRole: profile.userRole,
      });

      const traceSummary = res.traceSteps
        .map((s) => `${s.step}: ${s.detail}`)
        .join(' | ');

      if (res.proposedActions.length > 0) {
        const turnKey = `live-${Date.now()}`;
        setLiveProposalTurns((prev) => [
          ...prev,
          {
            id: turnKey,
            reply: res.reply,
            traceSteps: res.traceSteps,
            proposedActions: res.proposedActions,
          },
        ]);
        setMetaByIndex((prev) => ({
          ...prev,
          [res.reply.slice(0, 60)]: {
            proposedActions: res.proposedActions,
            traceSteps: res.traceSteps,
          },
        }));
      }

      await onPersistChatPair(trimmed, res.reply, traceSummary);
      if (res.proposedActions.length > 0) {
        // Keep action cards visible above clear after Firestore sync
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach LifeFlow AI assistant.');
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitPrompt(input);
  }

  async function handleConfirmAction(action: ProposedAction) {
    setError('');
    setActionState((prev) => ({ ...prev, [action.id]: 'running' }));
    try {
      await onExecuteProposedAction(action);
      setActionState((prev) => ({ ...prev, [action.id]: 'done' }));
    } catch (err) {
      setActionState((prev) => {
        const next = { ...prev };
        delete next[action.id];
        return next;
      });
      setError(err instanceof Error ? err.message : 'Failed to apply action.');
    }
  }

  function handleDismissAction(actionId: string) {
    setActionState((prev) => ({ ...prev, [actionId]: 'dismissed' }));
  }

  const activeProposals = liveProposalTurns.flatMap((t) =>
    t.proposedActions.filter((a) => actionState[a.id] !== 'dismissed'),
  );

  return (
    <div className="flex flex-col h-[calc(100vh-8.5rem)] min-h-[520px] bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">LifeFlow AI Assistant</h2>
          <p className="text-xs text-[#64748B]">
            Grounded in your {tasks.length} real task(s) · Mutations always ask for confirmation
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={async () => {
              await onClearChat();
              setLiveProposalTurns([]);
              setMetaByIndex({});
              setActionState({});
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#B91C1C] hover:bg-red-50 rounded-lg cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear chat
          </button>
        )}
      </div>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {messages.length === 0 && !loading && (
          <div className="max-w-xl mx-auto py-8 text-center space-y-5">
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-[#0F172A]">
                How can I help organize your day?
              </h3>
              <p className="text-sm text-[#64748B]">
                Ask me to prioritize, build a time-constrained schedule, spot overdue deadlines, or
                update tasks using your live database records.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void submitPrompt(q)}
                  className="px-3 py-2 text-xs font-medium text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const traceOpen = expandedTraceKey === msg.id;
          const localMeta = metaByIndex[msg.content.slice(0, 60)];
          return (
            <div
              key={msg.id}
              className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                  isUser
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A]'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>

                {!isUser && (msg.traceSummary || localMeta?.traceSteps?.length) && (
                  <div className="pt-2 border-t border-[#E2E8F0]">
                    <button
                      type="button"
                      onClick={() => setExpandedTraceKey(traceOpen ? null : msg.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      {traceOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                      Agent decision trace
                    </button>
                    {traceOpen && (
                      <p className="mt-1.5 text-xs text-[#475569] font-mono leading-relaxed break-words">
                        {msg.traceSummary ||
                          localMeta?.traceSteps.map((s) => `${s.step}: ${s.detail}`).join(' | ')}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Confirmation cards for proposed write/schedule actions */}
        {activeProposals.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-[#F1F5F9]">
            <p className="text-xs font-semibold text-[#334155]">
              Proposed Actions — Confirm to Apply
            </p>
            {activeProposals.map((action) => {
              const state = actionState[action.id];
              return (
                <div
                  key={action.id}
                  className="bg-white border border-[#BFDBFE] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-medium text-[#0F172A]">{action.label}</p>
                    {action.type === 'create_task' && (
                      <p className="text-xs text-[#64748B]">
                        {action.payload.scope} · {action.payload.category} · Due{' '}
                        {action.payload.deadline} · {action.payload.estimatedMinutes} min ·{' '}
                        {action.payload.priority}
                      </p>
                    )}
                    {action.type === 'update_task_priority' && (
                      <p className="text-xs text-[#64748B]">{action.reason}</p>
                    )}
                    {action.type === 'apply_schedule' && (
                      <p className="text-xs text-[#64748B]">
                        {action.schedule.summary}
                      </p>
                    )}
                  </div>

                  {state === 'done' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D]">
                      <Check className="w-3.5 h-3.5" />
                      Applied
                    </span>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleConfirmAction(action)}
                        disabled={state === 'running'}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
                      >
                        {state === 'running' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDismissAction(action.id)}
                        disabled={state === 'running'}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Skip
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-3 text-sm text-[#475569] flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
              Analyzing your tasks and deciding actions...
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-[#B91C1C] text-xs rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Quick Prompts Bar & Input */}
      <div className="border-t border-[#E2E8F0] p-4 space-y-3 bg-[#F8FAFC]">
        {messages.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void submitPrompt(q)}
                disabled={loading}
                className="px-2.5 py-1 text-xs text-[#475569] bg-white border border-[#E2E8F0] rounded-lg hover:border-[#1D4ED8] hover:text-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="flex items-center gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={1500}
            placeholder="Ask LifeFlow AI to organize, prioritize, or reschedule your tasks..."
            className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
