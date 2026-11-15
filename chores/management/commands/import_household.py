"""
Load (or update) a household from a YAML file, so a family's real rooms and
chores don't have to be typed into the app one by one.

    python manage.py import_household household.yaml --dry-run
    python manage.py import_household household.yaml

See household.example.yaml for the format. Running it again after editing the
file updates what's there (matched by name) instead of making duplicates; it
never deletes anything that isn't in the file.
"""
import re
import secrets
from datetime import date, datetime, time, timedelta
from pathlib import Path

import yaml
from django.conf import settings
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from chores.models import STARTING_DATA_IMPORT, Completion, Floor, Household, Member, Room, Task, new_id

COLORS = ['sky', 'peach', 'lilac', 'butter', 'mint', 'pink']
ROLES = ['admin', 'adult', 'kid']
PRIORITIES = ['low', 'medium', 'high']
ICON_DIR = Path(settings.BASE_DIR) / 'frontend' / 'src' / 'rooms'


class DryRun(Exception):
    """Raised to roll back the transaction after a dry run."""


# ---------- Friendly value parsers ----------

def parse_minutes(value, where):
    """5, "5", "5 min", "1 h", "1.5 h", "1 h 30 min", "90m"."""
    if value is None:
        return 15
    if isinstance(value, (int, float)):
        return max(1, round(value))
    text = str(value).strip().lower()
    total = 0.0
    found = False
    for num, unit in re.findall(r'(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)?', text):
        found = True
        total += float(num) * (60 if unit and unit.startswith('h') else 1)
    if not found:
        raise CommandError(f'{where}: could not read the time "{value}" (try "10 min" or "1 h")')
    return max(1, round(total))


def parse_every(value, where):
    """daily | weekly | monthly | "every 3 days" | "3 days" | "2 weeks" | "6 months" | "as needed"."""
    text = str(value or '').strip().lower()
    if text.replace('-', ' ').replace('_', ' ') in ('as needed', 'asneeded', 'when needed'):
        return {'freq_kind': 'asNeeded'}
    text = text.removeprefix('every').strip()
    if text in ('day', 'daily', '1 day'):
        return {'freq_kind': 'daily'}
    if text in ('week', 'weekly', '1 week'):
        return {'freq_kind': 'weekly'}
    if text in ('month', 'monthly', '1 month'):
        return {'freq_kind': 'monthly'}
    m = re.fullmatch(r'(\d+)\s*(day|days|week|weeks|month|months)', text)
    if not m:
        raise CommandError(f'{where}: could not read "every: {value}" (try daily, weekly, monthly, "3 days" or "as needed")')
    n, unit = int(m.group(1)), m.group(2)
    unit = unit if unit.endswith('s') else unit + 's'
    return {'freq_kind': 'every', 'freq_n': n, 'freq_unit': unit}


def parse_day(value, where, today: date) -> date:
    """2026-11-10 | today | yesterday | "3 days ago" | "2 weeks ago" | "4 months ago"."""
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    text = str(value).strip().lower()
    if text == 'today':
        return today
    if text == 'yesterday':
        return today - timedelta(days=1)
    m = re.fullmatch(r'(\d+)\s*(day|days|week|weeks|month|months)\s+ago', text)
    if m:
        n, unit = int(m.group(1)), m.group(2)
        return today - timedelta(days=n * (1 if unit.startswith('day') else 7 if unit.startswith('week') else 30))
    try:
        return date.fromisoformat(text)
    except ValueError:
        raise CommandError(f'{where}: could not read the date "{value}" (try 2026-11-10, yesterday or "3 days ago")')


def as_list(value):
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def task_name(item, where):
    """A task can be just a name, or a mapping with name + details."""
    if isinstance(item, str):
        return item.strip(), {}
    if isinstance(item, dict) and item.get('name'):
        return str(item['name']).strip(), item
    raise CommandError(f'{where}: each task needs a name')


class Command(BaseCommand):
    help = 'Create or update a household (members, floors, rooms and chores) from a YAML file.'

    def add_arguments(self, parser):
        parser.add_argument('file', help='Path to the YAML file (see household.example.yaml)')
        parser.add_argument('--dry-run', action='store_true', help='Show what would change, then undo it')
        parser.add_argument('--reset-passwords', action='store_true',
                            help='Also set passwords for logins that already exist')

    def handle(self, *args, **opts):
        path = Path(opts['file'])
        if not path.exists():
            raise CommandError(f'File not found: {path}')
        try:
            doc = yaml.safe_load(path.read_text(encoding='utf-8')) or {}
        except yaml.YAMLError as e:
            raise CommandError(f'The file is not valid YAML:\n{e}')

        self.notes: list[str] = []
        self.passwords: list[tuple[str, str]] = []
        self.counts = {k: [0, 0] for k in ('members', 'floors', 'rooms', 'tasks')}  # [created, updated]
        self.icon_keys = {p.stem for p in ICON_DIR.glob('*.svg')} if ICON_DIR.exists() else set()
        self.reset_passwords = opts['reset_passwords']

        db = settings.DATABASES['default']
        self.stdout.write(f"Database: {db.get('ENGINE', '').rsplit('.', 1)[-1]} {db.get('HOST') or db.get('NAME')}")
        try:
            with transaction.atomic():
                household = self.import_doc(doc)
                if opts['dry_run']:
                    raise DryRun()
        except DryRun:
            self.report(household, dry_run=True)
            return
        self.report(household, dry_run=False)

    # ---------- Import ----------

    def import_doc(self, doc):
        hh_info = doc.get('household') or {}
        name = str(hh_info.get('name') or 'Our Home').strip()[:80]
        # Find the household through a login in the file (names aren't unique across families).
        usernames = [str(m.get('username')).strip() for m in as_list(doc.get('members')) if isinstance(m, dict) and m.get('username')]
        existing = Member.objects.filter(user__username__in=usernames).select_related('household').first()
        if existing:
            household = existing.household
            household.name = name
            household.save(update_fields=['name'])
            self.notes.append(f"Updating {existing.name}'s household \"{name}\".")
        else:
            household = Household.objects.create(id=new_id('h'), name=name)
            self.notes.append(f'Created the household "{name}".')

        members = self.import_members(household, as_list(doc.get('members')))
        floors = self.import_floors(household, as_list(doc.get('floors')))
        self.import_rooms(household, as_list(doc.get('rooms')), floors, members)
        return household

    def bump(self, kind, created):
        self.counts[kind][0 if created else 1] += 1

    def import_members(self, household, items):
        if not items:
            raise CommandError('Add at least one person under "members" (the first admin needs a username).')
        by_name = {}
        used_colors = set(household.members.values_list('color', flat=True))
        for i, item in enumerate(items):
            where = f'members[{i + 1}]'
            if isinstance(item, str):
                item = {'name': item}
            name = str(item.get('name') or '').strip()
            if not name:
                raise CommandError(f'{where}: name is required')
            role = str(item.get('role') or ('admin' if i == 0 else 'adult')).lower()
            if role not in ROLES:
                raise CommandError(f'{where}: role must be one of {", ".join(ROLES)}')
            color = str(item.get('color') or '').lower()
            if color and color not in COLORS:
                raise CommandError(f'{where}: color must be one of {", ".join(COLORS)}')

            member = household.members.filter(name__iexact=name).first()
            created = member is None
            if created:
                color = color or next((c for c in COLORS if c not in used_colors), COLORS[i % len(COLORS)])
                member = Member(id=new_id('m'), household=household, name=name)
            member.name = name
            member.initial = (item.get('initial') or name[:1]).upper()[:2]
            member.role = role
            member.age = item.get('age') if isinstance(item.get('age'), int) else None
            if color:
                member.color = color
            used_colors.add(member.color)

            username = str(item.get('username') or '').strip()
            if username:
                member.user = self.login_for(username, item.get('password'), member, where)
            member.save()
            self.bump('members', created)
            by_name[name.lower()] = member

        if not household.members.filter(role='admin', user__isnull=False).exists():
            raise CommandError('The household needs an admin with a username (role: admin, username: ...).')
        return by_name

    def login_for(self, username, password, member, where):
        user = User.objects.filter(username__iexact=username).first()
        if user:
            other = Member.objects.filter(user=user).exclude(pk=member.pk).first()
            if other:
                raise CommandError(f'{where}: the login "{username}" already belongs to {other.name} in {other.household}.')
            if password and self.reset_passwords:
                user.set_password(str(password))
                user.save()
                self.passwords.append((username, '(set from the file)'))
            return user
        user = User(username=username)
        if password:
            user.set_password(str(password))
            self.passwords.append((username, '(set from the file)'))
        else:
            temp = f'home-{secrets.token_hex(4)}'
            user.set_password(temp)
            self.passwords.append((username, temp))
        user.save()
        return user

    def import_floors(self, household, items):
        names = [str(f).strip() for f in items] or ['Upstairs', 'Downstairs']
        floors = {}
        for order, name in enumerate(names):
            floor = household.floors.filter(name__iexact=name).first()
            created = floor is None
            if created:
                floor = Floor(id=new_id('f'), household=household)
            floor.name = name
            floor.sort_order = order
            floor.save()
            self.bump('floors', created)
            floors[name.lower()] = floor
        return floors

    def import_rooms(self, household, items, floors, members):
        today = timezone.localdate()
        for order, item in enumerate(items):
            where = f'rooms[{order + 1}]'
            if not isinstance(item, dict) or not item.get('name'):
                raise CommandError(f'{where}: each room needs a name')
            name = str(item['name']).strip()
            where = f'room "{name}"'
            floor_name = str(item.get('floor') or next(iter(floors.values())).name).strip().lower()
            floor = floors.get(floor_name)
            if not floor:
                raise CommandError(f'{where}: floor "{item.get("floor")}" is not listed under "floors"')
            icon = str(item.get('icon') or 'door').strip()
            if self.icon_keys and icon not in self.icon_keys:
                self.notes.append(f'{where}: there is no icon file "{icon}.svg"; it will show the door icon.')
            tint = str(item.get('color') or 'sky').lower()
            if tint not in COLORS:
                raise CommandError(f'{where}: color must be one of {", ".join(COLORS)}')

            room = household.rooms.filter(name__iexact=name).first()
            created = room is None
            if created:
                room = Room(id=new_id('r'), household=household)
            room.name, room.floor, room.icon, room.tint, room.sort_order = name, floor, icon[:16], tint, order
            room.save()
            self.bump('rooms', created)

            for t in as_list(item.get('upkeep')):
                n, d = task_name(t, where)
                self.save_task(household, room, 'upkeep', n, d, members, today, f'{where} upkeep "{n}"')
            for t in as_list(item.get('maintenance')):
                n, d = task_name(t, where)
                self.save_task(household, room, 'maintenance', n, d, members, today, f'{where} maintenance "{n}"')
            for t in as_list(item.get('todos')):
                n, d = task_name(t, where)
                self.save_task(household, room, 'oneTime', n, d, members, today, f'{where} to-do "{n}"')

    def save_task(self, household, room, ttype, name, d, members, today, where):
        task = Task.objects.filter(room=room, type=ttype, name__iexact=name).first()
        created = task is None
        if created:
            task = Task(id=new_id('t'), household=household, room=room, type=ttype, created_at=timezone.now())
        task.name = name
        task.estimate_min = parse_minutes(d.get('minutes', d.get('time')), where)
        task.archived = False
        task.freq_kind = task.freq_unit = task.priority = task.when_kind = ''
        task.freq_n = task.freq_weekday = task.when_date = None
        task.owner = None

        if ttype in ('upkeep', 'maintenance'):
            default = 'weekly' if ttype == 'upkeep' else '3 months'
            for k, v in parse_every(d.get('every', default), where).items():
                setattr(task, k, v)
        if ttype in ('maintenance', 'oneTime') and d.get('owner'):
            owner = members.get(str(d['owner']).strip().lower())
            if not owner:
                raise CommandError(f'{where}: owner "{d["owner"]}" is not listed under "members"')
            task.owner = owner
        if ttype == 'oneTime':
            priority = str(d.get('priority') or 'medium').lower()
            if priority not in PRIORITIES:
                raise CommandError(f'{where}: priority must be low, medium or high')
            task.priority = priority
            if d.get('due'):
                task.when_kind, task.when_date = 'date', parse_day(d['due'], where, today)
            else:
                task.when_kind = 'none'
        task.save()
        self.bump('tasks', created)

        if d.get('last_done') and ttype != 'oneTime':
            day = parse_day(d['last_done'], where, today)
            if day > today:
                raise CommandError(f'{where}: last_done can\'t be in the future')
            who = members.get(str(d.get('done_by') or '').strip().lower()) or room.household.members.filter(role='admin').first()
            start = timezone.make_aware(datetime.combine(day, time.min))
            if not task.completions.filter(completed_at__gte=start, completed_at__lt=start + timedelta(days=1)).exists():
                when = timezone.make_aware(datetime.combine(day, time(12, 0)))
                Completion.objects.create(id=new_id('c'), task=task, member=who,
                                          completed_at=min(when, timezone.now()), minutes=task.estimate_min,
                                          session_id=STARTING_DATA_IMPORT)

    # ---------- Output ----------

    def report(self, household, dry_run):
        style = self.style
        self.stdout.write('')
        for note in self.notes:
            self.stdout.write(f'  - {note}')
        for kind, (made, updated) in self.counts.items():
            self.stdout.write(f'  {kind:<8} {made} new, {updated} updated')
        if dry_run:
            self.stdout.write(style.WARNING('\nDry run: nothing was saved. Run again without --dry-run to import.'))
            return
        self.stdout.write(style.SUCCESS(f'\nImported "{household.name}". Invite code: {household.invite_code}'))
        if self.passwords:
            self.stdout.write('\nLogins:')
            for username, pw in self.passwords:
                self.stdout.write(f'  {username:<16} {pw}')
            if any(not pw.startswith('(') for _, pw in self.passwords):
                self.stdout.write(style.WARNING('Temporary passwords are only shown now. Share each one with that person.'))
