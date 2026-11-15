"""
Data model for Our Home. Mirrors frontend/src/domain/types.ts.

Primary keys are short strings so the React app can create rows
optimistically with its own ids (see frontend/src/store/store.tsx).
"""
import secrets
import time

from django.conf import settings
from django.db import models


def new_id(prefix: str = 'x') -> str:
    return f'{prefix}_{int(time.time() * 1000):x}{secrets.token_hex(3)}'


def new_invite_code() -> str:
    return secrets.token_urlsafe(6).replace('-', 'x').replace('_', 'y').upper()


class Household(models.Model):
    id = models.CharField(primary_key=True, max_length=40, default=new_id)
    name = models.CharField(max_length=80, default='Our Home')
    invite_code = models.CharField(max_length=16, unique=True, default=new_invite_code)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Member(models.Model):
    ROLES = [('admin', 'Admin'), ('adult', 'Adult'), ('kid', 'Kid')]
    COLORS = [(c, c) for c in ('sky', 'peach', 'lilac', 'butter', 'mint', 'pink')]

    id = models.CharField(primary_key=True, max_length=40, default=new_id)
    household = models.ForeignKey(Household, on_delete=models.CASCADE, related_name='members')
    # Null for family members without their own login (e.g. young kids).
    user = models.OneToOneField(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='member')
    name = models.CharField(max_length=40)
    initial = models.CharField(max_length=2)
    role = models.CharField(max_length=10, choices=ROLES, default='adult')
    age = models.PositiveSmallIntegerField(null=True, blank=True)
    color = models.CharField(max_length=10, choices=COLORS, default='sky')
    # Small square photo as a data URL (resized in the app), so no file storage is needed.
    photo = models.TextField(blank=True)

    def __str__(self):
        return f'{self.name} ({self.household})'


class Floor(models.Model):
    id = models.CharField(primary_key=True, max_length=40, default=new_id)
    household = models.ForeignKey(Household, on_delete=models.CASCADE, related_name='floors')
    name = models.CharField(max_length=40)
    sort_order = models.IntegerField(default=0)

    class Meta:
        ordering = ['sort_order']

    def __str__(self):
        return self.name


class Room(models.Model):
    TINTS = [(t, t) for t in ('sky', 'lilac', 'peach', 'mint', 'butter', 'pink')]

    id = models.CharField(primary_key=True, max_length=40, default=new_id)
    household = models.ForeignKey(Household, on_delete=models.CASCADE, related_name='rooms')
    floor = models.ForeignKey(Floor, on_delete=models.PROTECT, related_name='rooms')
    name = models.CharField(max_length=60)
    # An icon file name from frontend/src/rooms (e.g. 'oven').
    icon = models.CharField(max_length=16, default='desk')
    tint = models.CharField(max_length=10, choices=TINTS, default='sky')
    sort_order = models.IntegerField(default=0)

    class Meta:
        ordering = ['sort_order']

    def __str__(self):
        return self.name


class Task(models.Model):
    TYPES = [('upkeep', 'Upkeep'), ('maintenance', 'Maintenance'), ('oneTime', 'One-time')]
    FREQ_KINDS = [('daily', 'Daily'), ('weekly', 'Weekly'), ('monthly', 'Monthly'), ('every', 'Every X'), ('asNeeded', 'As needed')]
    UNITS = [('days', 'Days'), ('weeks', 'Weeks'), ('months', 'Months')]
    PRIORITIES = [('low', 'Low'), ('medium', 'Medium'), ('high', 'High')]
    WHEN_KINDS = [('today', 'Today'), ('week', 'This week'), ('date', 'Date'), ('none', 'No date')]

    id = models.CharField(primary_key=True, max_length=40, default=new_id)
    household = models.ForeignKey(Household, on_delete=models.CASCADE, related_name='tasks')
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name='tasks')
    type = models.CharField(max_length=12, choices=TYPES)
    name = models.CharField(max_length=120)
    estimate_min = models.PositiveIntegerField(default=15)
    created_at = models.DateTimeField()
    archived = models.BooleanField(default=False)

    # Recurring (upkeep + maintenance)
    freq_kind = models.CharField(max_length=10, choices=FREQ_KINDS, blank=True)
    freq_n = models.PositiveSmallIntegerField(null=True, blank=True)
    freq_unit = models.CharField(max_length=10, choices=UNITS, blank=True)
    freq_weekday = models.PositiveSmallIntegerField(null=True, blank=True)

    # One-time
    priority = models.CharField(max_length=10, choices=PRIORITIES, blank=True)
    when_kind = models.CharField(max_length=10, choices=WHEN_KINDS, blank=True)
    when_date = models.DateField(null=True, blank=True)

    # Maintenance + one-time only. Null = "Anyone". Upkeep is never assigned.
    owner = models.ForeignKey(Member, null=True, blank=True, on_delete=models.SET_NULL, related_name='owned_tasks')

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(type='upkeep') | models.Q(owner__isnull=True),
                name='upkeep_never_assigned',
            ),
        ]

    def __str__(self):
        return self.name


# Completions that only set a chore's "last done" date when a home is set up (sample home or
# household import). They are not real work, so the Family screen never counts them.
STARTING_DATA_SAMPLE = 'sample'
STARTING_DATA_IMPORT = 'import'


class Completion(models.Model):
    id = models.CharField(primary_key=True, max_length=40, default=new_id)
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name='completions')
    member = models.ForeignKey(Member, on_delete=models.CASCADE, related_name='completions')
    completed_at = models.DateTimeField()
    minutes = models.PositiveIntegerField()
    session_id = models.CharField(max_length=40, blank=True)

    class Meta:
        indexes = [models.Index(fields=['task', '-completed_at'])]
