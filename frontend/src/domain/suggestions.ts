import type { Frequency } from './types';

/**
 * Typical chores for each room icon, offered when someone adds a room.
 * Every room gets Tidy up, Sweep floor and Mop floor (a room's own list can
 * change their timing by using the same name). Icons that aren't listed here
 * (new SVGs) get just those three.
 */

export interface SuggestedTask {
  type: 'upkeep' | 'maintenance';
  name: string;
  minutes: number;
  frequency: Frequency;
}

const daily: Frequency = { kind: 'daily' };
const weekly: Frequency = { kind: 'weekly' };
const monthly: Frequency = { kind: 'monthly' };
const asNeeded: Frequency = { kind: 'asNeeded' };
const every = (n: number, unit: 'days' | 'weeks' | 'months'): Frequency => ({ kind: 'every', n, unit });

const up = (name: string, minutes: number, frequency: Frequency): SuggestedTask => ({ type: 'upkeep', name, minutes, frequency });
const fix = (name: string, minutes: number, frequency: Frequency): SuggestedTask => ({ type: 'maintenance', name, minutes, frequency });

/** Suggested for every room. */
export const EVERY_ROOM: SuggestedTask[] = [
  up('Tidy up', 10, daily),
  up('Sweep floor', 10, weekly),
  up('Mop floor', 15, weekly),
];

const BATHROOM: SuggestedTask[] = [
  up('Clean toilet', 10, every(3, 'days')),
  up('Wipe sink & mirror', 5, every(2, 'days')),
  up('Wipe surfaces', 5, every(3, 'days')),
  up('Scrub tub & shower', 15, weekly),
  up('Swap towels', 5, weekly),
  up('Empty trash', 5, weekly),
  up('Mop floor', 10, weekly),
  up('Refill toiletries', 5, asNeeded),
  fix('Wash bath mat', 15, monthly),
  fix('Descale shower head', 20, every(3, 'months')),
  fix('Wash shower curtain', 15, every(3, 'months')),
  fix('Clean exhaust fan', 15, every(6, 'months')),
];

const BY_ICON: Record<string, SuggestedTask[]> = {
  oven: [
    up('Wipe counters', 5, daily),
    up('Run & empty dishwasher', 10, daily),
    up('Wipe stovetop', 5, every(3, 'days')),
    up('Take out trash', 5, every(3, 'days')),
    up('Sweep floor', 10, every(3, 'days')),
    up('Mop floor', 20, weekly),
    up('Wipe down appliances', 10, weekly),
    up('Clean backsplash', 10, weekly),
    up('Toss old food from fridge', 10, weekly),
    up('Wipe microwave', 10, every(2, 'weeks')),
    up('Wipe outside of cabinets', 15, every(2, 'weeks')),
    fix('Clean inside of fridge', 30, monthly),
    fix('Clean utensil tray', 15, monthly),
    fix('Organize inside of cabinets', 45, every(3, 'months')),
    fix('Organize pantry', 45, every(3, 'months')),
  ],
  toilet: BATHROOM,
  bath: BATHROOM,
  bed: [
    up('Make bed', 5, daily),
    up('Change sheets', 15, weekly),
    up('Vacuum floor', 10, weekly),
    up('Wipe down mirror', 5, weekly),
    up('Dust surfaces', 10, every(2, 'weeks')),
    fix('Sort through clothes', 60, every(6, 'months')),
  ],
  sofa: [
    up('Wipe coffee table', 5, every(3, 'days')),
    up('Vacuum floor', 15, weekly),
    up('Dust surfaces', 10, weekly),
    up('Vacuum couch cushions', 15, monthly),
    fix('Wash throw blankets', 15, monthly),
  ],
  washer: [
    up('Fold & put away', 15, every(2, 'days')),
    up('Wipe machines', 10, monthly),
    fix('Clean washer drum', 30, monthly),
    fix('Clean dryer vent', 30, every(6, 'months')),
  ],
  desk: [
    up('Clear desk', 5, daily),
    up('Empty trash', 5, weekly),
    up('Vacuum floor', 10, weekly),
    up('Dust surfaces', 10, weekly),
    up('Wipe keyboard & screen', 10, every(2, 'weeks')),
    fix('Organize drawers', 30, every(3, 'months')),
  ],
  dumbbell: [
    up('Put away weights', 5, daily),
    up('Wipe down equipment', 10, every(3, 'days')),
    fix('Wash workout mats', 15, monthly),
  ],
  garage: [
    up('Take out recycling', 10, weekly),
    up('Sweep floor', 20, every(2, 'weeks')),
    up('Clean out car', 30, monthly),
    fix('Organize shelves', 60, every(3, 'months')),
  ],
  kids: [
    up('Pick up toys', 10, daily),
    up('Make bed', 5, daily),
    up('Put away clothes', 10, every(2, 'days')),
    up('Vacuum floor', 10, weekly),
    up('Change sheets', 15, weekly),
    fix('Declutter toys', 30, every(3, 'months')),
    fix('Sort outgrown clothes', 45, every(6, 'months')),
  ],
  // Outside (plant icon): sweeping is the patio; no mopping.
  plant: [
    up('Water plants', 10, every(3, 'days')),
    up('Sweep patio & walkway', 10, weekly),
    up('Mow the lawn', 45, weekly),
    up('Weed', 30, every(2, 'weeks')),
    up('Clean up leaves', 30, asNeeded),
    fix('Fertilize plants', 15, monthly),
    fix('Repot plants', 45, every(6, 'months')),
  ],
  door: [
    up('Line up shoes', 5, every(3, 'days')),
    up('Shake out doormat', 5, weekly),
    up('Wipe door handles', 5, weekly),
    fix('Wash front door', 20, every(3, 'months')),
  ],
};

/** Every-room chores that don't make sense for a kind of room. */
const SKIP: Record<string, string[]> = { plant: ['Sweep floor', 'Mop floor'] };

/** Icon file names that mean the same kind of room. */
const SAME_AS: Record<string, string> = { bathtub: 'bath', couch: 'sofa', laundry: 'washer', dumbell: 'dumbbell' };

export function suggestionsFor(icon: string): SuggestedTask[] {
  const key = SAME_AS[icon] ?? icon;
  const own = BY_ICON[key] ?? [];
  const skip = new Set(SKIP[key] ?? []);
  // The every-room chores come first; a room's own version (same name) replaces the default.
  const shared = EVERY_ROOM.filter((t) => !skip.has(t.name)).map((t) => own.find((o) => o.name === t.name) ?? t);
  const sharedNames = new Set(shared.map((t) => t.name));
  return [...shared, ...own.filter((t) => !sharedNames.has(t.name))];
}
