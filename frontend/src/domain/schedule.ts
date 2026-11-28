import type {
  AppData, Completion, Frequency, ID, MaintenanceTask, OneTimeTask, Room, Task, UpkeepTask,
} from './types';

const DAY = 24 * 60 * 60 * 1000;

export function intervalDays(f: Frequency): number {
  switch (f.kind) {
    case 'daily': return 1;
    case 'weekly': return 7;
    case 'monthly': return 30;
    case 'every': return f.n * (f.unit === 'days' ? 1 : f.unit === 'weeks' ? 7 : 30);
    case 'asNeeded': return Infinity;
  }
}

/** "As needed" tasks are never due and don't count toward a room's Clean score. */
export const isAsNeeded = (t: { frequency: Frequency }) => t.frequency.kind === 'asNeeded';

/** Sort helper for days-until-due values (as-needed tasks are Infinity and go last). */
export const byDays = (a: number, b: number) => (a === b ? 0 : a - b);


export function frequencyLabel(f: Frequency): string {
  switch (f.kind) {
    case 'daily': return 'Daily';
    case 'weekly': return 'Weekly';
    case 'monthly': return 'Monthly';
    case 'every': {
      if (f.n === 1) return f.unit === 'days' ? 'Daily' : f.unit === 'weeks' ? 'Weekly' : 'Monthly';
      return `Every ${f.n} ${f.unit}`;
    }
    case 'asNeeded': return 'As needed';
  }
}


export function formatMin(m: number): string {
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h} h ${r} min` : `${h} h`;
  }
  return `${m} min`;
}

export function formatMinShort(m: number): string {
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const r = m % 60;
    return `${h} h ${String(r).padStart(2, '0')} m`;
  }
  return `${m} m`;
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function startOfWeek(d: Date): Date {
  const x = startOfDay(d);
  const dow = (x.getDay() + 6) % 7; // Monday = 0
  x.setDate(x.getDate() - dow);
  return x;
}

export function startOfMonth(d: Date): Date {
  const x = startOfDay(d);
  x.setDate(1);
  return x;
}

export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function lastCompletion(taskId: ID, completions: Completion[]): Completion | undefined {
  let best: Completion | undefined;
  for (const c of completions) {
    if (c.taskId === taskId && (!best || c.completedAt > best.completedAt)) best = c;
  }
  return best;
}

export function completedToday(taskId: ID, completions: Completion[], now = new Date()): Completion | undefined {
  const sod = startOfDay(now).getTime();
  const c = lastCompletion(taskId, completions);
  return c && new Date(c.completedAt).getTime() >= sod ? c : undefined;
}

/** How "used up" a recurring task is: 0 = just done, 1 = due now, >1 = past its rhythm. */
export function dueRatio(task: UpkeepTask | MaintenanceTask, completions: Completion[], now = new Date()): number {
  if (isAsNeeded(task)) return 0;
  const interval = intervalDays(task.frequency);
  const last = lastCompletion(task.id, completions);
  if (!last) {
    // Never done: count from when it was added, so a freshly set-up room starts clean
    // and each chore comes due after its first cycle.
    const added = (startOfDay(now).getTime() - startOfDay(new Date(task.createdAt)).getTime()) / DAY;
    return Math.max(0, added) / interval;
  }
  const elapsed = (startOfDay(now).getTime() - startOfDay(new Date(last.completedAt)).getTime()) / DAY;
  return elapsed / interval;
}

/** Whole days until a recurring task is due again (<= 0 means due today). */
export function daysUntilDue(task: UpkeepTask | MaintenanceTask, completions: Completion[], now = new Date()): number {
  if (isAsNeeded(task)) return Infinity;
  const interval = intervalDays(task.frequency);
  return Math.round(interval - dueRatio(task, completions, now) * interval);
}

/** Friendly chip text. Never says late or overdue. */
export function dueChip(task: UpkeepTask, completions: Completion[], now = new Date()): { label: string; tone: 'due' | 'later' | 'done' } {
  if (isAsNeeded(task)) return { label: 'As needed', tone: 'later' };
  const d = daysUntilDue(task, completions, now);
  if (d <= 0) return { label: 'Due today', tone: 'due' };
  if (d === 1) return { label: 'Tomorrow', tone: 'later' };
  return { label: `In ${d} days`, tone: 'later' };
}

/**
 * Freshness of a single upkeep task, 0..1. Not due yet = fully fresh (1).
 * Once due it starts at 0.5 and falls to 0 when a full interval overdue.
 */
function freshness(ratio: number): number {
  if (ratio < 1) return 1;
  return Math.max(0, Math.min(1, 1 - ratio / 2));
}

export function upkeepFor(roomId: ID, tasks: Task[]): UpkeepTask[] {
  return tasks.filter((t): t is UpkeepTask => t.type === 'upkeep' && t.roomId === roomId && !t.archived);
}

export function maintenanceFor(roomId: ID | null, tasks: Task[]): MaintenanceTask[] {
  return tasks.filter((t): t is MaintenanceTask =>
    t.type === 'maintenance' && !t.archived && (roomId === null || t.roomId === roomId));
}

/** To-dos not done yet. `keep` holds on to ones just checked off on the current screen. */
export function oneTimeFor(roomId: ID | null, tasks: Task[], completions: Completion[], keep?: (id: ID) => boolean): OneTimeTask[] {
  return tasks.filter((t): t is OneTimeTask =>
    t.type === 'oneTime' && !t.archived && (roomId === null || t.roomId === roomId)
    && (!lastCompletion(t.id, completions) || !!keep?.(t.id)));
}

/** Clean score for a room (0..100). Only upkeep counts. */
/** Upkeep that counts toward the Clean score (everything except "As needed"). */
export function scoredUpkeepFor(roomId: ID, tasks: Task[]): UpkeepTask[] {
  return upkeepFor(roomId, tasks).filter((t) => !isAsNeeded(t));
}

export function roomCleanScore(roomId: ID, data: Pick<AppData, 'tasks' | 'completions'>, now = new Date()): number {
  const up = scoredUpkeepFor(roomId, data.tasks);
  if (up.length === 0) return 100;
  const avg = up.reduce((n, t) => n + freshness(dueRatio(t, data.completions, now)), 0) / up.length;
  return Math.round(avg * 100);
}

export type CleanStatus = 'clean' | 'due' | 'care';

export function cleanStatus(score: number): CleanStatus {
  if (score >= 75) return 'clean';
  if (score >= 40) return 'due';
  return 'care';
}

export function homeCleanScore(data: Pick<AppData, 'tasks' | 'completions' | 'rooms'>, now = new Date()): number {
  const rooms = data.rooms.filter((r) => scoredUpkeepFor(r.id, data.tasks).length > 0);
  if (rooms.length === 0) return 100;
  return Math.round(rooms.reduce((n, r) => n + roomCleanScore(r.id, data, now), 0) / rooms.length);
}

/** Maintenance is "Now" when due within a week (and not already done today); otherwise "Future". */
export function maintenanceBucket(task: MaintenanceTask, completions: Completion[], now = new Date()): 'now' | 'future' {
  if (completedToday(task.id, completions, now)) return 'future';
  return daysUntilDue(task, completions, now) <= 7 ? 'now' : 'future';
}

export function maintenanceDueCount(roomId: ID, data: Pick<AppData, 'tasks' | 'completions'>, now = new Date()): number {
  return maintenanceFor(roomId, data.tasks)
    .filter((t) => !completedToday(t.id, data.completions, now) && maintenanceBucket(t, data.completions, now) === 'now').length;
}

export function lastDoneLabel(taskId: ID, completions: Completion[], now = new Date()): string {
  const c = lastCompletion(taskId, completions);
  if (!c) return 'never done';
  const days = Math.round((startOfDay(now).getTime() - startOfDay(new Date(c.completedAt)).getTime()) / DAY);
  if (days <= 0) return 'done today';
  if (days < 14) return `last done ${days} days ago`;
  if (days < 60) return `last done ${Math.round(days / 7)} wk ago`;
  return `last done ${Math.round(days / 30)} mo ago`;
}

export function futureLabel(task: MaintenanceTask, completions: Completion[], now = new Date()): string {
  if (isAsNeeded(task)) return 'as needed';
  const d = daysUntilDue(task, completions, now);
  if (d < 14) return `in ${d} days`;
  if (d < 60) return `in about ${Math.round(d / 7)} weeks`;
  return `in about ${Math.round(d / 30)} months`;
}

export function oneTimeLabel(task: OneTimeTask, now = new Date()): string {
  const w = task.when;
  switch (w.kind) {
    case 'today': return 'Today';
    case 'week': return 'This week';
    case 'none': return 'No date';
    case 'date': {
      const d = new Date(w.date + 'T12:00:00');
      const diff = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / DAY);
      if (diff <= 0) return 'Today';
      if (diff < 7) return 'By ' + d.toLocaleDateString(undefined, { weekday: 'long' });
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    }
  }
}

export function roomById(rooms: Room[], id: ID): Room | undefined {
  return rooms.find((r) => r.id === id);
}

/** Short "last done" text for a row: "today", "yesterday", "Tue", "Nov 3", or "never". */
export function lastDoneShort(taskId: ID, completions: Completion[], now = new Date()): string {
  const c = lastCompletion(taskId, completions);
  if (!c) return 'never';
  const d = new Date(c.completedAt);
  const days = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / DAY);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'short' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

/** Long form for settings: "Today", "Yesterday" or "Tuesday, Nov 3". */
export function lastDoneLong(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / DAY);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

/**
 * Completions created when a home is set up (sample home or household import) only set
 * each chore's "last done" date. They aren't real work, so the Family screen skips them.
 */
const STARTING_DATA = new Set(['sample', 'import']);
export function isRealCompletion(c: Completion): boolean {
  return !c.sessionId || !STARTING_DATA.has(c.sessionId);
}
