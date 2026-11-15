"""
Plain dict converters between the models and the JSON shapes the React app
uses (camelCase, nested `frequency` / `when` objects; see types.ts).
"""
from datetime import date

from django.utils.dateparse import parse_date, parse_datetime
from rest_framework.exceptions import ValidationError

from .models import Completion, Floor, Household, Member, Room, Task


def household_json(h: Household):
    return {'id': h.id, 'name': h.name, 'inviteCode': h.invite_code}


def member_json(m: Member):
    d = {'id': m.id, 'householdId': m.household_id, 'name': m.name, 'initial': m.initial,
         'role': m.role, 'color': m.color, 'hasLogin': m.user_id is not None}
    if m.age is not None:
        d['age'] = m.age
    if m.photo:
        d['photo'] = m.photo
    return d


def floor_json(f: Floor):
    return {'id': f.id, 'householdId': f.household_id, 'name': f.name, 'sortOrder': f.sort_order}


def room_json(r: Room):
    return {'id': r.id, 'householdId': r.household_id, 'floorId': r.floor_id, 'name': r.name,
            'icon': r.icon, 'tint': r.tint, 'sortOrder': r.sort_order}


def _frequency_json(t: Task):
    if t.freq_kind == 'every':
        return {'kind': 'every', 'n': t.freq_n or 1, 'unit': t.freq_unit or 'days'}
    return {'kind': t.freq_kind or 'weekly'}


def _when_json(t: Task):
    d = t.when_date.isoformat() if t.when_date else None
    if t.when_kind == 'today':
        return {'kind': 'today', 'date': d}
    if t.when_kind == 'week':
        return {'kind': 'week', 'weekOf': d}
    if t.when_kind == 'date':
        return {'kind': 'date', 'date': d}
    return {'kind': 'none'}


def task_json(t: Task):
    d = {'id': t.id, 'householdId': t.household_id, 'roomId': t.room_id, 'type': t.type, 'name': t.name,
         'estimateMin': t.estimate_min, 'createdAt': t.created_at.isoformat()}
    if t.archived:
        d['archived'] = True
    if t.type in ('upkeep', 'maintenance'):
        d['frequency'] = _frequency_json(t)
    if t.type in ('maintenance', 'oneTime'):
        d['ownerId'] = t.owner_id
    if t.type == 'oneTime':
        d['priority'] = t.priority or 'medium'
        d['when'] = _when_json(t)
    return d


def completion_json(c: Completion):
    d = {'id': c.id, 'taskId': c.task_id, 'memberId': c.member_id,
         'completedAt': c.completed_at.isoformat(), 'minutes': c.minutes}
    if c.session_id:
        d['sessionId'] = c.session_id
    return d


def _date(value) -> date | None:
    if not value:
        return None
    parsed = parse_date(str(value)[:10])
    if not parsed:
        raise ValidationError({'date': 'Invalid date'})
    return parsed


def _int(value, default, lo, hi):
    try:
        return max(lo, min(int(value), hi))
    except (TypeError, ValueError):
        return default


def apply_task_payload(task: Task, data: dict, household: Household):
    """Copy a frontend Task JSON object onto a model instance (not saved)."""
    ttype = data.get('type')
    if ttype not in ('upkeep', 'maintenance', 'oneTime'):
        raise ValidationError({'type': 'Must be upkeep, maintenance or oneTime'})
    name = (data.get('name') or '').strip()
    if not name:
        raise ValidationError({'name': 'Name is required'})
    try:
        room = Room.objects.get(pk=data.get('roomId'), household=household)
    except Room.DoesNotExist:
        raise ValidationError({'roomId': 'Unknown room'})

    task.household = household
    task.room = room
    task.type = ttype
    task.name = name[:120]
    task.estimate_min = _int(data.get('estimateMin'), 15, 1, 24 * 60)
    if not task.created_at:
        task.created_at = parse_datetime(data.get('createdAt') or '')
    task.archived = bool(data.get('archived', False))

    task.freq_kind = task.freq_unit = task.priority = task.when_kind = ''
    task.freq_n = task.freq_weekday = task.when_date = None
    task.owner = None

    if ttype in ('upkeep', 'maintenance'):
        f = data.get('frequency') or {}
        kind = f.get('kind')
        if kind not in ('daily', 'weekly', 'monthly', 'every', 'asNeeded'):
            raise ValidationError({'frequency': 'Invalid frequency'})
        task.freq_kind = kind
        if kind == 'every':
            task.freq_n = _int(f.get('n'), 1, 1, 365)
            unit = f.get('unit')
            if unit not in ('days', 'weeks', 'months'):
                raise ValidationError({'frequency': 'Invalid unit'})
            task.freq_unit = unit

    if ttype in ('maintenance', 'oneTime') and data.get('ownerId'):
        try:
            task.owner = Member.objects.get(pk=data['ownerId'], household=household)
        except Member.DoesNotExist:
            raise ValidationError({'ownerId': 'Unknown member'})

    if ttype == 'oneTime':
        p = data.get('priority') or 'medium'
        if p not in ('low', 'medium', 'high'):
            raise ValidationError({'priority': 'Invalid priority'})
        task.priority = p
        w = data.get('when') or {'kind': 'none'}
        kind = w.get('kind')
        if kind not in ('today', 'week', 'date', 'none'):
            raise ValidationError({'when': 'Invalid when'})
        task.when_kind = kind
        task.when_date = _date(w.get('weekOf') if kind == 'week' else w.get('date'))
    return task
