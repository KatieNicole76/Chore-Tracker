import {
  createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode,
} from 'react';
import type { AppData, CleaningSession, Completion, Floor, ID, Member, Room, Task } from '../domain/types';
import { homeCleanScore, startOfDay } from '../domain/schedule';
import { AuthError, apiJson, keepStorage, publicPost, send, setLoggedOutHandler, tokens } from '../api';

const SESSION_KEY = 'our-home:session';

let idCounter = 0;
export const newId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

type Action =
  | { type: 'load'; snapshot: Snapshot }
  | { type: 'checkTask'; taskId: ID; completionId: ID }
  | { type: 'uncheckTask'; taskId: ID; completionId: ID }
  | { type: 'saveTask'; task: Task }
  | { type: 'deleteTask'; taskId: ID }
  | { type: 'saveRoom'; room: Room }
  | { type: 'addFloor'; floor: Floor }
  | { type: 'addMember'; member: Member }
  | { type: 'moveCompletion'; completionId: ID; completedAt: string }
  | { type: 'logTask'; taskId: ID; completionId: ID; completedAt: string }
  | { type: 'updateMember'; memberId: ID; patch: Partial<Pick<Member, 'name' | 'color' | 'photo'>> }
  | { type: 'renameHousehold'; name: string }
  | { type: 'startSession'; session: CleaningSession }
  | { type: 'sessionToggle'; taskId: ID; completionId: ID; undoId?: ID }
  | { type: 'sessionUpdate'; patch: Partial<CleaningSession> }
  | { type: 'endSession' };

interface Snapshot {
  household: AppData['household'];
  me: ID;
  members: Member[];
  floors: Floor[];
  rooms: Room[];
  tasks: Task[];
  completions: Completion[];
}

function readLocal<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}
function writeLocal(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* ignore */ }
}

/** A task can be checked off any number of times, so adding never replaces an earlier check-off. */
function addCompletion(state: AppData, taskId: ID, completionId: ID, sessionId?: ID): AppData {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return state;
  return {
    ...state,
    completions: [...state.completions, {
      id: completionId, taskId, memberId: state.currentMemberId,
      completedAt: new Date().toISOString(), minutes: task.estimateMin, sessionId,
    }],
  };
}

function reducer(state: AppData | null, a: Action): AppData | null {
  if (a.type === 'load') {
    const { me, ...rest } = a.snapshot;
    // Check-offs always count for whoever is signed in on this device.
    return { ...rest, meId: me, currentMemberId: me, session: state ? state.session : readLocal<CleaningSession>(SESSION_KEY) };
  }
  if (!state) return state;
  switch (a.type) {
    case 'checkTask': return addCompletion(state, a.taskId, a.completionId);
    case 'uncheckTask': return { ...state, completions: state.completions.filter((c) => c.id !== a.completionId) };
    case 'saveTask': {
      const exists = state.tasks.some((t) => t.id === a.task.id);
      return { ...state, tasks: exists ? state.tasks.map((t) => (t.id === a.task.id ? a.task : t)) : [...state.tasks, a.task] };
    }
    case 'deleteTask': return { ...state, tasks: state.tasks.map((t) => (t.id === a.taskId ? { ...t, archived: true } : t)) };
    case 'saveRoom': {
      const exists = state.rooms.some((r) => r.id === a.room.id);
      return { ...state, rooms: exists ? state.rooms.map((r) => (r.id === a.room.id ? a.room : r)) : [...state.rooms, a.room] };
    }
    case 'addFloor': return { ...state, floors: [...state.floors, a.floor] };
    case 'addMember': return { ...state, members: [...state.members, a.member] };
    case 'updateMember': return {
      ...state,
      members: state.members.map((m) => (m.id === a.memberId ? { ...m, ...a.patch, ...(a.patch.name ? { initial: a.patch.name[0].toUpperCase() } : {}) } : m)),
    };
    case 'renameHousehold': return { ...state, household: { ...state.household, name: a.name } };
    case 'logTask': {
      const task = state.tasks.find((t) => t.id === a.taskId);
      if (!task) return state;
      return {
        ...state,
        completions: [...state.completions, { id: a.completionId, taskId: a.taskId, memberId: state.currentMemberId, completedAt: a.completedAt, minutes: task.estimateMin }],
      };
    }
    case 'moveCompletion': return {
      ...state,
      completions: state.completions.map((c) => (c.id === a.completionId ? { ...c, completedAt: a.completedAt } : c)),
    };
    case 'startSession': return { ...state, session: { ...a.session, startScore: homeCleanScore(state) } };
    case 'sessionToggle': {
      if (!state.session) return state;
      const s = state.session;
      const isDone = s.doneTaskIds.includes(a.taskId);
      const next = a.undoId
        ? { ...state, completions: state.completions.filter((c) => c.id !== a.undoId) }
        : addCompletion(state, a.taskId, a.completionId, s.id);
      return { ...next, session: { ...s, doneTaskIds: isDone ? s.doneTaskIds.filter((x) => x !== a.taskId) : [...s.doneTaskIds, a.taskId] } };
    }
    case 'sessionUpdate': return state.session ? { ...state, session: { ...state.session, ...a.patch } } : state;
    case 'endSession': return { ...state, session: null };
  }
}

/** The API call for one action (run later, in order). Local-only actions return null. */
function requestFor(a: Action, state: AppData): (() => Promise<unknown>) | null {
  const check = (taskId: ID, completionId: ID, sessionId?: ID) => () => send('POST', `/api/tasks/${taskId}/toggle/`, {
    memberId: state.currentMemberId, dayStart: startOfDay(new Date()).toISOString(), completionId, sessionId, add: true,
  });
  const uncheck = (taskId: ID, completionId: ID) => () => send('POST', `/api/tasks/${taskId}/toggle/`, { undoId: completionId });
  switch (a.type) {
    case 'checkTask': return check(a.taskId, a.completionId);
    case 'uncheckTask': return uncheck(a.taskId, a.completionId);
    case 'sessionToggle': return a.undoId ? uncheck(a.taskId, a.undoId) : check(a.taskId, a.completionId, state.session?.id);
    case 'saveTask': return () => send('PUT', `/api/tasks/${a.task.id}/`, a.task);
    case 'deleteTask': return () => send('DELETE', `/api/tasks/${a.taskId}/`);
    case 'saveRoom': return () => send('PUT', `/api/rooms/${a.room.id}/`, a.room);
    case 'addFloor': return () => send('POST', '/api/floors/', a.floor);
    case 'addMember': return () => send('POST', '/api/members/', a.member);
    case 'updateMember': return () => send('PATCH', `/api/members/${a.memberId}/`, a.patch);
    case 'renameHousehold': return () => send('PATCH', '/api/household/', { name: a.name });
    case 'logTask': return () => send('POST', `/api/tasks/${a.taskId}/log/`, { completionId: a.completionId, completedAt: a.completedAt });
    case 'moveCompletion': return () => send('PATCH', `/api/completions/${a.completionId}/`, { completedAt: a.completedAt });
    default: return null;
  }
}

export type Status = 'signedOut' | 'loading' | 'ready' | 'error';

export interface SignUpInput {
  username: string; password: string; name: string;
  householdName?: string; inviteCode?: string; sample?: boolean;
}

interface Store {
  status: Status;
  data: AppData | null;
  dispatch: (a: Action) => void;
  reload: () => Promise<void>;
  resetSample: () => Promise<void>;
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<void>;
  signOut: () => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, localDispatch] = useReducer(reducer, null);
  const [status, setStatus] = useState<Status>(tokens.access() ? 'loading' : 'signedOut');
  const dataRef = useRef(data);
  useEffect(() => { dataRef.current = data; }, [data]);
  const pending = useRef(0);
  // Requests go out one at a time, in the order they happened (e.g. a new room before its tasks).
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const signOut = useCallback(() => {
    tokens.clear();
    writeLocal('our-home:member', null); // setting from older versions
    writeLocal(SESSION_KEY, null);
    setStatus('signedOut');
  }, []);
  useEffect(() => setLoggedOutHandler(() => setStatus('signedOut')), []);

  const reload = useCallback(async () => {
    try {
      const snapshot = await apiJson<Snapshot>('/api/household/');
      localDispatch({ type: 'load', snapshot });
      setStatus('ready');
    } catch (e) {
      if (!(e instanceof AuthError)) setStatus((s) => (s === 'ready' ? s : 'error'));
    }
  }, []);

  useEffect(() => { if (status === 'loading') reload(); }, [status, reload]);
  useEffect(() => { if (status === 'ready') keepStorage(); }, [status]);

  // Pick up changes made on other phones.
  useEffect(() => {
    if (status !== 'ready') return;
    const refresh = () => { if (pending.current === 0 && document.visibilityState === 'visible') reload(); };
    const t = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(t); window.removeEventListener('focus', refresh); };
  }, [status, reload]);

  useEffect(() => {
    if (!data) return;
    writeLocal(SESSION_KEY, data.session);
  }, [data]);

  const dispatch = useCallback((a: Action) => {
    const before = dataRef.current;
    localDispatch(a);
    if (!before) return;
    const run = requestFor(a, before);
    if (!run) return;
    pending.current += 1;
    queue.current = queue.current
      .then(run)
      .catch((e) => {
        if (!(e instanceof AuthError)) console.error(e);
        return reload();
      })
      .finally(() => { pending.current -= 1; });
  }, [reload]);

  const resetSample = useCallback(async () => {
    const snapshot = await apiJson<Snapshot>('/api/household/reset-sample/', { method: 'POST' });
    localDispatch({ type: 'load', snapshot });
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const t = await publicPost<{ access: string; refresh: string }>('/api/token/', { username, password })
      .catch(() => { throw new Error("That username and password don't match."); });
    tokens.save(t.access, t.refresh);
    setStatus('loading');
  }, []);

  const signUp = useCallback(async (input: SignUpInput) => {
    const t = await publicPost<{ access: string; refresh: string }>('/api/register/', input);
    tokens.save(t.access, t.refresh);
    setStatus('loading');
  }, []);

  const value = useMemo(
    () => ({ status, data, dispatch, reload, resetSample, signIn, signUp, signOut }),
    [status, data, dispatch, reload, resetSample, signIn, signUp, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function useCtx() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside provider');
  return s;
}

/** For screens that only render once the household is loaded. */
export function useStore() {
  const s = useCtx();
  if (!s.data) throw new Error('Household not loaded');
  return s as Store & { data: AppData };
}

export function useAuthStore() { return useCtx(); }

export function useData() { return useStore().data; }

/**
 * Check-offs made on the current screen. A task shows as checked only while you stay on the screen where
 * you ticked it (so you can untick a mistake). Come back later and it looks normal again, ready to be
 * checked off another time.
 */
export function useCheckOffs() {
  const { dispatch } = useStore();
  const [checked, setChecked] = useState<Record<ID, ID>>({});
  const toggle = useCallback((taskId: ID) => {
    const prev = checked[taskId];
    if (prev) {
      dispatch({ type: 'uncheckTask', taskId, completionId: prev });
      setChecked((c) => { const n = { ...c }; delete n[taskId]; return n; });
    } else {
      const completionId = newId('c');
      dispatch({ type: 'checkTask', taskId, completionId });
      setChecked((c) => ({ ...c, [taskId]: completionId }));
    }
  }, [checked, dispatch]);
  return {
    toggle,
    isChecked: (taskId: ID) => taskId in checked,
    /** The check-off made on this screen, if any. */
    completionId: (taskId: ID): ID | undefined => checked[taskId],
  };
}
