import type { AppData, ID, Room, UpkeepTask } from './types';
import { dueRatio, upkeepFor } from './schedule';

export interface PlannedRoom {
  room: Room;
  tasks: UpkeepTask[];
  minutes: number;
}

export interface CleaningPlan {
  rooms: PlannedRoom[]; // in cleaning order, only rooms with tasks
  emptyRooms: Room[]; // chosen rooms that got no tasks ("None")
  plannedMinutes: number;
  taskCount: number;
}

/** Skip tasks that were done very recently. */
const MIN_RATIO = 0.25;

/**
 * Builds a cleaning list: the most-needed upkeep in the chosen rooms that fits
 * in the time, grouped one room at a time and kept on the same floor.
 */
export function buildPlan(
  data: Pick<AppData, 'tasks' | 'completions' | 'floors'>,
  chosenRooms: Room[],
  minutes: number,
  now = new Date(),
): CleaningPlan {
  const pool: { task: UpkeepTask; ratio: number }[] = [];
  for (const r of chosenRooms) {
    for (const t of upkeepFor(r.id, data.tasks)) {
      const ratio = dueRatio(t, data.completions, now);
      if (ratio >= MIN_RATIO) pool.push({ task: t, ratio });
    }
  }
  pool.sort((a, b) => b.ratio - a.ratio || a.task.estimateMin - b.task.estimateMin);

  let left = minutes;
  const picked: typeof pool = [];
  for (const p of pool) {
    if (p.task.estimateMin <= left) {
      picked.push(p);
      left -= p.task.estimateMin;
    }
  }

  const need = new Map<ID, number>();
  for (const p of picked) need.set(p.task.roomId, Math.max(need.get(p.task.roomId) ?? 0, p.ratio));
  const floorOrder = new Map(data.floors.map((f) => [f.id, f.sortOrder]));

  const rooms: PlannedRoom[] = chosenRooms
    .filter((r) => need.has(r.id))
    .sort((a, b) =>
      (floorOrder.get(a.floorId) ?? 0) - (floorOrder.get(b.floorId) ?? 0)
      || (need.get(b.id)! - need.get(a.id)!))
    .map((room) => {
      const tasks = picked.filter((p) => p.task.roomId === room.id).map((p) => p.task);
      return { room, tasks, minutes: tasks.reduce((n, t) => n + t.estimateMin, 0) };
    });

  return {
    rooms,
    emptyRooms: chosenRooms.filter((r) => !need.has(r.id)),
    plannedMinutes: minutes - left,
    taskCount: picked.length,
  };
}
