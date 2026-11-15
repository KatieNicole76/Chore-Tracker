"""Sample rooms and chores (same home as frontend/src/domain/sampleData.ts)."""
from datetime import timedelta

from django.utils import timezone

from .models import Completion, Floor, Household, Member, Room, Task, new_id

ROOMS = [
    # key, floor, name, icon, tint
    ('bath', 'up', 'Bathroom', 'toilet', 'sky'),
    ('kids', 'up', "Kids' room", 'kids', 'lilac'),
    ('guest', 'up', 'Guest room', 'bed', 'butter'),
    ('main', 'up', 'Main bedroom', 'bed', 'pink'),
    ('laundry', 'down', 'Laundry', 'laundry', 'butter'),
    ('kitchen', 'down', 'Kitchen', 'oven', 'peach'),
    ('living', 'down', 'Living room', 'couch', 'mint'),
    ('entry', 'down', 'Entryway', 'door', 'pink'),
]

D = {'freq_kind': 'daily'}
W = {'freq_kind': 'weekly'}
M = {'freq_kind': 'monthly'}


def E(n, unit):
    return {'freq_kind': 'every', 'freq_n': n, 'freq_unit': unit}


UPKEEP = [
    # room, name, minutes, frequency, last done (days ago)
    ('bath', 'Clean toilet', 10, E(3, 'days'), 5),
    ('bath', 'Wipe sink & mirror', 5, E(2, 'days'), 4),
    ('bath', 'Scrub shower', 15, W, 9),
    ('bath', 'Restock towels & paper', 5, W, 3),
    ('kids', 'Make bed & tidy floor', 10, D, 1),
    ('kids', 'Vacuum floor', 10, W, 6),
    ('guest', 'Pick up clutter', 10, E(2, 'days'), 1),
    ('guest', 'Vacuum floor', 10, W, 3),
    ('guest', 'Dust shelves', 10, E(2, 'weeks'), 13),
    ('main', 'Change sheets', 15, W, 5),
    ('main', 'Dust surfaces', 10, E(2, 'weeks'), 6),
    ('main', 'Tidy nightstands', 5, D, 0),
    ('laundry', 'Fold & put away', 15, E(2, 'days'), 2),
    ('laundry', 'Wipe machines', 10, M, 20),
    ('kitchen', 'Wipe counters', 5, D, 1),
    ('kitchen', 'Run & empty dishwasher', 10, D, 1),
    ('kitchen', 'Mop floor', 20, W, 6),
    ('kitchen', 'Wipe microwave', 10, E(2, 'weeks'), 9),
    ('kitchen', 'Wipe fridge shelves', 15, M, 21),
    ('kitchen', 'Take out trash', 5, E(3, 'days'), 0),
    ('living', 'Vacuum rug', 15, E(3, 'days'), 2),
    ('living', 'Dust shelves', 10, W, 4),
    ('living', 'Fluff cushions & tidy', 5, D, 0),
    ('entry', 'Sweep', 5, W, 3),
    ('entry', 'Line up shoes', 5, E(3, 'days'), 1),
]

MAINT = [
    ('main', 'Organize makeup drawer', 30, E(3, 'months'), None),
    ('main', 'Sort through clothes', 60, E(6, 'months'), 200),
    ('kitchen', 'Organize pantry', 45, E(3, 'months'), 120),
    ('kitchen', 'Deep clean oven', 60, E(6, 'months'), 120),
    ('kids', 'Declutter toy bins', 30, E(3, 'months'), 55),
    ('laundry', 'Change the air filter', 10, E(3, 'months'), 88),
    ('bath', 'Descale shower head', 20, E(3, 'months'), 95),
    ('laundry', 'Clean dryer vent', 30, E(6, 'months'), 100),
    ('entry', 'Clear the gutters', 40, E(6, 'months'), 2),
    ('bath', 'Seal shower grout', 30, E(6, 'months'), 4),
]

ONCE = [
    ('main', 'Fix squeaky closet door', 15, 'high', 'week'),
    ('entry', 'Drop off donations', 20, 'high', 'date'),
    ('kitchen', 'Fix loose cabinet hinge', 15, 'medium', 'none'),
    ('kitchen', 'Replace fridge water filter', 10, 'medium', 'none'),
    ('living', 'Hang family photos', 30, 'low', 'none'),
    ('entry', 'Touch up hallway paint', 45, 'low', 'none'),
]

INTERVAL_DAYS = {'daily': 1, 'weekly': 7, 'monthly': 30}
UNIT_DAYS = {'days': 1, 'weeks': 7, 'months': 30}


def _interval(f):
    if f['freq_kind'] == 'every':
        return f['freq_n'] * UNIT_DAYS[f['freq_unit']]
    return INTERVAL_DAYS[f['freq_kind']]


def ensure_default_floors(household: Household):
    if not household.floors.exists():
        Floor.objects.create(id=new_id('f'), household=household, name='Upstairs', sort_order=0)
        Floor.objects.create(id=new_id('f'), household=household, name='Downstairs', sort_order=1)


def seed_sample(household: Household, member: Member):
    """Replace the household's floors, rooms and tasks with the sample home."""
    Task.objects.filter(household=household).delete()
    Room.objects.filter(household=household).delete()
    Floor.objects.filter(household=household).delete()

    now = timezone.now()
    floors = {
        'up': Floor.objects.create(id=new_id('f'), household=household, name='Upstairs', sort_order=0),
        'down': Floor.objects.create(id=new_id('f'), household=household, name='Downstairs', sort_order=1),
    }
    rooms = {}
    for i, (key, floor, name, icon, tint) in enumerate(ROOMS):
        rooms[key] = Room.objects.create(id=new_id('r'), household=household, floor=floors[floor],
                                         name=name, icon=icon, tint=tint, sort_order=i)
    created = now - timedelta(days=400)

    def ago(days, hour=18):
        t = (now - timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0)
        return min(t, now - timedelta(minutes=1))

    completions = []
    for n, (room, name, mins, freq, last) in enumerate(UPKEEP):
        t = Task.objects.create(id=new_id('t'), household=household, room=rooms[room], type='upkeep',
                                name=name, estimate_min=mins, created_at=created, **freq)
        step = max(1, _interval(freq))
        d = last
        while d <= max(last, 6):
            completions.append(Completion(id=new_id('c'), task=t, member=member,
                                          completed_at=ago(d, 9 + n % 10), minutes=mins))
            d += step
    for room, name, mins, freq, last in MAINT:
        t = Task.objects.create(id=new_id('t'), household=household, room=rooms[room], type='maintenance',
                                name=name, estimate_min=mins, created_at=created, **freq)
        if last is not None:
            completions.append(Completion(id=new_id('c'), task=t, member=member,
                                          completed_at=ago(last), minutes=mins))
    today = timezone.localdate()
    monday = today - timedelta(days=today.weekday())
    saturday = today + timedelta(days=(5 - today.weekday()) % 7 or 7)
    for room, name, mins, prio, when in ONCE:
        Task.objects.create(id=new_id('t'), household=household, room=rooms[room], type='oneTime', name=name,
                            estimate_min=mins, created_at=created, priority=prio, when_kind=when,
                            when_date=monday if when == 'week' else saturday if when == 'date' else None)
    Completion.objects.bulk_create(completions)
