// Core data model for Our Home. See docs/DATA_MODEL.md for the backend plan.

export type ID = string;

export interface Household {
  id: ID;
  name: string;
  /** Share this so family members can join when they sign up. */
  inviteCode?: string;
}

export type MemberRole = 'admin' | 'adult' | 'kid';

export interface Member {
  id: ID;
  householdId: ID;
  name: string;
  initial: string;
  role: MemberRole;
  age?: number;
  /** Key into MEMBER_COLORS */
  color: MemberColor;
  /** False for family members without their own login (e.g. young kids). */
  hasLogin?: boolean;
  /** Profile photo as a small data URL. */
  photo?: string;
}

export type MemberColor = 'sky' | 'peach' | 'lilac' | 'butter' | 'mint' | 'pink';

export interface Floor {
  id: ID;
  householdId: ID;
  name: string;
  sortOrder: number;
}

export type RoomTint = 'sky' | 'lilac' | 'peach' | 'mint' | 'butter' | 'pink';

export interface Room {
  id: ID;
  householdId: ID;
  floorId: ID;
  name: string;
  /** An icon file name from src/rooms (see ui/roomIcons.ts). */
  icon: string;
  tint: RoomTint;
  sortOrder: number;
}

export type TaskType = 'upkeep' | 'maintenance' | 'oneTime';

export type FrequencyUnit = 'days' | 'weeks' | 'months';

/**
 * Daily, Weekly, Monthly, Every N days/weeks/months, or As needed (never due; just marked done when it happens).
 * Repeats count from the last time it was done.
 */
export type Frequency =
  | { kind: 'daily' }
  | { kind: 'weekly' }
  | { kind: 'monthly' }
  | { kind: 'every'; n: number; unit: FrequencyUnit }
  | { kind: 'asNeeded' };

export type Priority = 'low' | 'medium' | 'high';

/** When a one-time to-do should happen. */
export type OneTimeWhen =
  | { kind: 'today'; date: string }
  | { kind: 'week'; weekOf: string } // Monday of the week, YYYY-MM-DD
  | { kind: 'date'; date: string }
  | { kind: 'none' };

interface TaskBase {
  id: ID;
  householdId: ID;
  roomId: ID;
  name: string;
  estimateMin: number;
  createdAt: string; // ISO
  archived?: boolean;
}

/** Repeating shared chore. Never assigned. Drives the room's Clean score. */
export interface UpkeepTask extends TaskBase {
  type: 'upkeep';
  frequency: Frequency;
}

/** Rare recurring job (change air filter, deep clean oven). Optional owner. */
export interface MaintenanceTask extends TaskBase {
  type: 'maintenance';
  frequency: Frequency;
  ownerId: ID | null; // null = Anyone
}

/** Do once, then done. Optional owner. */
export interface OneTimeTask extends TaskBase {
  type: 'oneTime';
  priority: Priority;
  when: OneTimeWhen;
  ownerId: ID | null;
}

export type Task = UpkeepTask | MaintenanceTask | OneTimeTask;

export interface Completion {
  id: ID;
  taskId: ID;
  memberId: ID;
  completedAt: string; // ISO
  minutes: number;
  sessionId?: ID;
}

export interface CleaningSession {
  id: ID;
  floorId: ID | 'all';
  /** Set when cleaning just one room (the "Clean room" button in a room). */
  roomId?: ID;
  minutes: number;
  /** Rooms in cleaning order with the planned upkeep task ids. Empty = "None". */
  plan: { roomId: ID; taskIds: ID[] }[];
  startedAt: string;
  /** Accumulated paused time handling: remaining seconds when paused */
  pausedRemaining: number | null;
  extraMinutes: number;
  doneTaskIds: ID[];
  startScore: number;
}

export interface AppData {
  household: Household;
  members: Member[];
  floors: Floor[];
  rooms: Room[];
  tasks: Task[];
  completions: Completion[];
  /** The signed-in person's member id. */
  meId: ID;
  /** Who check-offs are credited to on this device (defaults to meId). */
  currentMemberId: ID;
  session: CleaningSession | null;
}
