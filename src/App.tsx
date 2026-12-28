import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Loader2, Menu, Plus } from 'lucide-react';
import { auth, signOutUser } from './lib/firebase';
import {
  applyBatchPriorityAnalysis,
  applyTaskPriorityUpdate,
  clearChatHistory,
  createTask,
  deleteTask,
  ensureUserProfile,
  loadSampleDemoTasks,
  saveChatMessage,
  saveDailySchedule,
  subscribeChatMessages,
  subscribeScheduleForDate,
  subscribeTasks,
  toggleTaskStatus,
  updateTaskDetails,
  updateUserPreferences,
} from './lib/firestoreService';
import { fetchPriorityAnalysis } from './lib/api';
import { buildSampleTasks, getTodayDateKey, isTaskOverdue } from './lib/taskUtils';
import type {
  AppPage,
  ChatMessageItem,
  DailySchedule,
  PriorityAnalysisResult,
  ProposedAction,
  ScheduleBlock,
  TaskFormInput,
  TaskItem,
  UserProfile,
  UserRole,
} from './types/lifeflow';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthLanding } from './components/AuthLanding';
import { Sidebar } from './components/Sidebar';
import { TaskModal } from './components/TaskModal';
import { OverviewPage } from './components/OverviewPage';
import { TasksPage } from './components/TasksPage';
import { SchedulePage } from './components/SchedulePage';
import { AssistantPage } from './components/AssistantPage';
import { AnalyticsPage } from './components/AnalyticsPage';
import { SettingsPage } from './components/SettingsPage';

const PAGE_TITLES: Record<AppPage, string> = {
  overview: 'Overview',
  tasks: 'Tasks',
  schedule: 'AI Schedule',
  assistant: 'AI Assistant',
  analytics: 'Productivity Insights',
  settings: 'Settings',
};

function LifeFlowApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [todaySchedule, setTodaySchedule] = useState<DailySchedule | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [dataError, setDataError] = useState('');

  const [activePage, setActivePage] = useState<AppPage>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);

  const [analyzingPriorities, setAnalyzingPriorities] = useState(false);
  const [latestAnalysis, setLatestAnalysis] = useState<PriorityAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState('');
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [pendingAssistantPrompt, setPendingAssistantPrompt] = useState<string | null>(null);

  const todayKey = getTodayDateKey();
  const uid = user?.uid ?? null;

  // 1. Auth readiness gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setDataError('');
      if (!nextUser) {
        setProfile(null);
        setTasks([]);
        setTodaySchedule(null);
        setChatMessages([]);
        setAuthReady(true);
        return;
      }

      try {
        const ensured = await ensureUserProfile(
          nextUser.uid,
          nextUser.displayName || nextUser.email?.split('@')[0] || 'LifeFlow User',
        );
        setProfile(ensured);
      } catch (err) {
        setDataError(err instanceof Error ? err.message : 'Unable to load user profile.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // 2. Live Firestore subscriptions (strictly gated on authReady && uid && profile)
  const hasProfile = Boolean(profile);
  useEffect(() => {
    if (!authReady || !uid || !hasProfile) return;

    const unsubTasks = subscribeTasks(
      uid,
      (list) => {
        setTasks(list);
        setDataError('');
      },
      (err) => setDataError(err.message),
    );
    const unsubSchedule = subscribeScheduleForDate(
      uid,
      todayKey,
      (sched) => setTodaySchedule(sched),
      (err) => setDataError(err.message),
    );
    const unsubChat = subscribeChatMessages(
      uid,
      (msgs) => setChatMessages(msgs),
      (err) => setDataError(err.message),
    );

    return () => {
      unsubTasks();
      unsubSchedule();
      unsubChat();
    };
  }, [authReady, uid, hasProfile, todayKey]);

  const overdueCount = useMemo(
    () => tasks.filter((t) => isTaskOverdue(t)).length,
    [tasks],
  );

  async function handleSaveTask(input: TaskFormInput, taskId?: string) {
    if (!uid) return;
    if (taskId) {
      await updateTaskDetails(uid, taskId, input);
    } else {
      await createTask(uid, input);
    }
  }

  async function handleToggleTask(task: TaskItem) {
    if (!uid) return;
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    await toggleTaskStatus(uid, task.id, nextStatus);
  }

  async function handleDeleteTask(taskId: string) {
    if (!uid) return;
    await deleteTask(uid, taskId);
  }

  async function handleAnalyzePriorities() {
    if (!uid || !profile) return;
    setAnalysisError('');
    setAnalyzingPriorities(true);
    try {
      const result = await fetchPriorityAnalysis(tasks, profile.userRole);
      setLatestAnalysis(result);
      const idSet = new Set(tasks.map((t) => t.id));
      await applyBatchPriorityAnalysis(uid, result.items, idSet);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Unable to run priority analysis right now.',
      );
    } finally {
      setAnalyzingPriorities(false);
    }
  }

  async function handleSaveSchedule(data: {
    startTime: string;
    endTime: string;
    summary: string;
    reasoning: string;
    missedTaskTitle: string;
    blocks: ScheduleBlock[];
  }) {
    if (!uid) return;
    await saveDailySchedule(uid, todayKey, data);
  }

  async function handleLoadDemoData() {
    if (!uid || !profile) return;
    setLoadingDemo(true);
    try {
      await loadSampleDemoTasks(uid, buildSampleTasks());
      setProfile((prev) => (prev ? { ...prev, demoSeeded: true } : prev));
    } finally {
      setLoadingDemo(false);
    }
  }

  async function handleSavePreferences(prefs: {
    displayName: string;
    userRole: UserRole;
    defaultStartTime: string;
    defaultEndTime: string;
    breakMinutes: number;
  }) {
    if (!uid) return;
    await updateUserPreferences(uid, prefs);
    setProfile((prev) => (prev ? { ...prev, ...prefs } : prev));
  }

  async function handlePersistChatPair(
    userText: string,
    assistantText: string,
    traceSummary: string,
  ) {
    if (!uid) return;
    await saveChatMessage(uid, 'user', userText, '');
    await saveChatMessage(uid, 'assistant', assistantText, traceSummary);
  }

  async function handleClearChat() {
    if (!uid) return;
    await clearChatHistory(
      uid,
      chatMessages.map((m) => m.id),
    );
  }

  async function handleExecuteProposedAction(action: ProposedAction) {
    if (!uid) return;
    if (action.type === 'create_task') {
      await createTask(uid, action.payload);
    } else if (action.type === 'update_task_status') {
      await toggleTaskStatus(uid, action.taskId, action.status);
    } else if (action.type === 'update_task_priority') {
      await applyTaskPriorityUpdate(uid, action.taskId, action.priority, action.reason);
    } else if (action.type === 'delete_task') {
      await deleteTask(uid, action.taskId);
    } else if (action.type === 'apply_schedule') {
      await saveDailySchedule(uid, todayKey, {
        startTime: action.schedule.startTime,
        endTime: action.schedule.endTime,
        summary: action.schedule.summary,
        reasoning: action.schedule.reasoning,
        missedTaskTitle: '',
        blocks: action.schedule.blocks,
      });
    }
  }

  function handleRunScenarioPrompt(prompt: string) {
    setPendingAssistantPrompt(prompt);
    setActivePage('assistant');
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-[#475569]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
          Loading LifeFlow AI...
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <AuthLanding />;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        overdueCount={overdueCount}
        userName={profile.displayName}
        userEmail={user.email || ''}
        userRole={profile.userRole}
        onSignOut={() => void signOutUser()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean top bar */}
        <header className="h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-semibold tracking-tight text-[#0F172A] truncate">
              {PAGE_TITLES[activePage]}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setTaskModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Task
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {dataError && (
            <div className="bg-red-50 border border-red-200 text-[#B91C1C] text-sm rounded-xl px-4 py-3 break-words">
              {dataError}
            </div>
          )}

          {activePage === 'overview' && (
            <OverviewPage
              tasks={tasks}
              todaySchedule={todaySchedule}
              analyzingPriorities={analyzingPriorities}
              onAnalyzePriorities={() => void handleAnalyzePriorities()}
              onToggleTask={(t) => void handleToggleTask(t)}
              onOpenNewTask={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
              onNavigate={setActivePage}
              onLoadDemoData={handleLoadDemoData}
              loadingDemo={loadingDemo}
              demoSeeded={profile.demoSeeded}
            />
          )}

          {activePage === 'tasks' && (
            <TasksPage
              tasks={tasks}
              analyzingPriorities={analyzingPriorities}
              latestAnalysis={latestAnalysis}
              analysisError={analysisError}
              onAnalyzePriorities={() => void handleAnalyzePriorities()}
              onOpenNewTask={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
              onEditTask={(task) => {
                setEditingTask(task);
                setTaskModalOpen(true);
              }}
              onToggleTask={(t) => void handleToggleTask(t)}
              onDeleteTask={handleDeleteTask}
            />
          )}

          {activePage === 'schedule' && (
            <SchedulePage
              tasks={tasks}
              profile={profile}
              todaySchedule={todaySchedule}
              onSaveSchedule={handleSaveSchedule}
            />
          )}

          {activePage === 'assistant' && (
            <AssistantPage
              tasks={tasks}
              profile={profile}
              messages={chatMessages}
              pendingPrompt={pendingAssistantPrompt}
              onConsumePendingPrompt={() => setPendingAssistantPrompt(null)}
              onPersistChatPair={handlePersistChatPair}
              onClearChat={handleClearChat}
              onExecuteProposedAction={handleExecuteProposedAction}
            />
          )}

          {activePage === 'analytics' && <AnalyticsPage tasks={tasks} />}

          {activePage === 'settings' && (
            <SettingsPage
              profile={profile}
              userEmail={user.email || ''}
              onSavePreferences={handleSavePreferences}
              onLoadDemoData={handleLoadDemoData}
              loadingDemo={loadingDemo}
              onRunScenarioPrompt={handleRunScenarioPrompt}
            />
          )}
        </main>
      </div>

      <TaskModal
        open={taskModalOpen}
        editingTask={editingTask}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        onSave={handleSaveTask}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LifeFlowApp />
    </ErrorBoundary>
  );
}
