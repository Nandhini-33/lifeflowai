import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  FIELD_LIMITS,
  type ChatMessageItem,
  type DailySchedule,
  type PriorityAnalysisItem,
  type ScheduleBlock,
  type TaskFormInput,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
  type UserProfile,
  type UserRole,
} from '../types/lifeflow';
import { OperationType, db, handleFirestoreError } from './firebase';

function makeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  return `${prefix}_${random}`;
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const cleanName =
      displayName.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX) || 'LifeFlow User';
    const profilePayload = {
      ownerId: uid,
      displayName: cleanName,
      userRole: 'Student' as UserRole,
      defaultStartTime: '09:00',
      defaultEndTime: '18:00',
      breakMinutes: 10,
      demoSeeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);
    return {
      ownerId: uid,
      displayName: cleanName,
      userRole: 'Student',
      defaultStartTime: '09:00',
      defaultEndTime: '18:00',
      breakMinutes: 10,
      demoSeeded: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  prefs: Pick<
    UserProfile,
    'displayName' | 'userRole' | 'defaultStartTime' | 'defaultEndTime' | 'breakMinutes'
  >,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: prefs.displayName.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX) || 'LifeFlow User',
      userRole: prefs.userRole,
      defaultStartTime: prefs.defaultStartTime,
      defaultEndTime: prefs.defaultEndTime,
      breakMinutes: Math.max(
        FIELD_LIMITS.BREAK_MIN,
        Math.min(FIELD_LIMITS.BREAK_MAX, Math.round(prefs.breakMinutes)),
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeTasks(
  uid: string,
  onData: (tasks: TaskItem[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = `users/${uid}/tasks`;
  const q = query(
    collection(db, 'users', uid, 'tasks'),
    where('ownerId', '==', uid),
    limit(100),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: TaskItem[] = snapshot.docs
        .map((d) => ({
          ...(d.data() as Omit<TaskItem, 'id'>),
          id: d.id,
        }))
        .sort((a, b) => a.deadline.localeCompare(b.deadline));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createTask(uid: string, input: TaskFormInput): Promise<string> {
  const taskId = makeId('task');
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'tasks', taskId), {
      ownerId: uid,
      title: input.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX),
      description: input.description.trim().slice(0, FIELD_LIMITS.DESCRIPTION_MAX),
      scope: input.scope,
      category: input.category,
      deadline: input.deadline,
      estimatedMinutes: Math.max(
        FIELD_LIMITS.ESTIMATED_MIN,
        Math.min(FIELD_LIMITS.ESTIMATED_MAX, Math.round(input.estimatedMinutes)),
      ),
      priority: input.priority,
      status: 'pending',
      aiReason: '',
      aiQuadrant: '',
      aiPriorityRank: 0,
      completedAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskDetails(
  uid: string,
  taskId: string,
  input: TaskFormInput,
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      title: input.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX),
      description: input.description.trim().slice(0, FIELD_LIMITS.DESCRIPTION_MAX),
      scope: input.scope,
      category: input.category,
      deadline: input.deadline,
      estimatedMinutes: Math.max(
        FIELD_LIMITS.ESTIMATED_MIN,
        Math.min(FIELD_LIMITS.ESTIMATED_MAX, Math.round(input.estimatedMinutes)),
      ),
      priority: input.priority,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTaskStatus(
  uid: string,
  taskId: string,
  nextStatus: TaskStatus,
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      status: nextStatus,
      completedAt: nextStatus === 'completed' ? new Date().toISOString() : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function applyTaskPriorityUpdate(
  uid: string,
  taskId: string,
  priority: TaskPriority,
  aiReason: string,
  aiQuadrant: TaskItem['aiQuadrant'] = '',
  aiPriorityRank = 0,
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      priority,
      aiReason: aiReason.slice(0, FIELD_LIMITS.AI_REASON_MAX),
      aiQuadrant,
      aiPriorityRank: Math.max(0, Math.min(500, Math.round(aiPriorityRank))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function applyBatchPriorityAnalysis(
  uid: string,
  items: PriorityAnalysisItem[],
  existingTaskIds: Set<string>,
): Promise<void> {
  const validItems = items.filter((item) => existingTaskIds.has(item.taskId));
  if (validItems.length === 0) return;
  const path = `users/${uid}/tasks`;
  try {
    const batch = writeBatch(db);
    for (const item of validItems.slice(0, 50)) {
      batch.update(doc(db, 'users', uid, 'tasks', item.taskId), {
        priority: item.recommendedPriority,
        aiReason: item.reason.slice(0, FIELD_LIMITS.AI_REASON_MAX),
        aiQuadrant: item.quadrant,
        aiPriorityRank: Math.max(1, Math.min(500, Math.round(item.rank))),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadSampleDemoTasks(
  uid: string,
  samples: TaskFormInput[],
): Promise<void> {
  const path = `users/${uid}/tasks`;
  try {
    const batch = writeBatch(db);
    for (const input of samples.slice(0, 10)) {
      const taskId = makeId('demo');
      batch.set(doc(db, 'users', uid, 'tasks', taskId), {
        ownerId: uid,
        title: input.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX),
        description: input.description.trim().slice(0, FIELD_LIMITS.DESCRIPTION_MAX),
        scope: input.scope,
        category: input.category,
        deadline: input.deadline,
        estimatedMinutes: Math.max(
          FIELD_LIMITS.ESTIMATED_MIN,
          Math.min(FIELD_LIMITS.ESTIMATED_MAX, Math.round(input.estimatedMinutes)),
        ),
        priority: input.priority,
        status: 'pending',
        aiReason: '',
        aiQuadrant: '',
        aiPriorityRank: 0,
        completedAt: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'users', uid), {
      demoSeeded: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeScheduleForDate(
  uid: string,
  dateKey: string,
  onData: (schedule: DailySchedule | null) => void,
  onError: (err: Error) => void,
): () => void {
  const path = `users/${uid}/schedules/${dateKey}`;
  return onSnapshot(
    doc(db, 'users', uid, 'schedules', dateKey),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData({ ...(snapshot.data() as Omit<DailySchedule, 'id'>), id: snapshot.id });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function saveDailySchedule(
  uid: string,
  dateKey: string,
  data: {
    startTime: string;
    endTime: string;
    summary: string;
    reasoning: string;
    missedTaskTitle: string;
    blocks: ScheduleBlock[];
  },
): Promise<void> {
  const path = `users/${uid}/schedules/${dateKey}`;
  const ref = doc(db, 'users', uid, 'schedules', dateKey);
  const sanitizedBlocks = data.blocks.slice(0, FIELD_LIMITS.SCHEDULE_BLOCKS_MAX).map((b, i) => ({
    id: (b.id || `block-${i + 1}`).replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 80),
    taskId: (b.taskId || '').slice(0, 128),
    title: b.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX) || 'Task',
    startTime: b.startTime,
    endTime: b.endTime,
    durationMinutes: Math.max(5, Math.min(720, Math.round(b.durationMinutes || 30))),
    priority: b.priority,
    category: (b.category || 'General').slice(0, 40),
    reason: (b.reason || '').slice(0, FIELD_LIMITS.AI_REASON_MAX),
    isBreak: Boolean(b.isBreak),
  }));

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        dateKey,
        startTime: data.startTime,
        endTime: data.endTime,
        summary: data.summary.slice(0, FIELD_LIMITS.SCHEDULE_SUMMARY_MAX),
        reasoning: data.reasoning.slice(0, FIELD_LIMITS.SCHEDULE_REASONING_MAX),
        missedTaskTitle: data.missedTaskTitle.slice(0, FIELD_LIMITS.MISSED_TITLE_MAX),
        blocks: sanitizedBlocks,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        dateKey,
        startTime: data.startTime,
        endTime: data.endTime,
        summary: data.summary.slice(0, FIELD_LIMITS.SCHEDULE_SUMMARY_MAX),
        reasoning: data.reasoning.slice(0, FIELD_LIMITS.SCHEDULE_REASONING_MAX),
        missedTaskTitle: data.missedTaskTitle.slice(0, FIELD_LIMITS.MISSED_TITLE_MAX),
        blocks: sanitizedBlocks,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDailySchedule(uid: string, dateKey: string): Promise<void> {
  const path = `users/${uid}/schedules/${dateKey}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'schedules', dateKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function timestampToMillis(value: unknown): number {
  if (!value) return Number.MAX_SAFE_INTEGER;
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    const fn = (value as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn.call(value);
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const sec = Number((value as { seconds?: unknown }).seconds);
    if (Number.isFinite(sec)) return sec * 1000;
  }
  if (typeof value === 'string') {
    const parsed = new Date(value).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  return Number.MAX_SAFE_INTEGER;
}

export function subscribeChatMessages(
  uid: string,
  onData: (messages: ChatMessageItem[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = `users/${uid}/chats`;
  const q = query(
    collection(db, 'users', uid, 'chats'),
    where('ownerId', '==', uid),
    limit(60),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChatMessageItem[] = snapshot.docs
        .map((d) => ({
          ...(d.data() as Omit<ChatMessageItem, 'id'>),
          id: d.id,
        }))
        .sort((a, b) => timestampToMillis(a.createdAt) - timestampToMillis(b.createdAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function saveChatMessage(
  uid: string,
  role: 'user' | 'assistant',
  content: string,
  traceSummary = '',
): Promise<string> {
  const msgId = makeId('msg');
  const path = `users/${uid}/chats/${msgId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chats', msgId), {
      ownerId: uid,
      role,
      content: content.trim().slice(0, FIELD_LIMITS.CHAT_CONTENT_MAX) || '...',
      traceSummary: traceSummary.slice(0, FIELD_LIMITS.CHAT_TRACE_MAX),
      createdAt: serverTimestamp(),
    });
    return msgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearChatHistory(uid: string, messageIds: string[]): Promise<void> {
  if (!messageIds.length) return;
  const path = `users/${uid}/chats`;
  try {
    const batch = writeBatch(db);
    for (const id of messageIds.slice(0, 60)) {
      batch.delete(doc(db, 'users', uid, 'chats', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
