"""
REST API for Our Home. Every endpoint is scoped to the signed-in user's
household. Rows use client-generated string ids so the React app can update
optimistically and then sync.
"""
import re
from datetime import timedelta

from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Completion, Floor, Household, Member, Room, Task, new_id
from .seed import ensure_default_floors, seed_sample
from .serializers import (
    apply_task_payload, completion_json, floor_json, household_json, member_json, room_json, task_json,
)

COLORS = ['sky', 'peach', 'lilac', 'butter', 'mint', 'pink']
PHOTO_RE = re.compile(r'^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')
MAX_PHOTO_CHARS = 400_000  # the app sends ~256px JPEGs, usually 15-40 KB


def _member(request) -> Member:
    try:
        return request.user.member
    except Member.DoesNotExist:
        raise PermissionDenied('This account is not part of a household.')


def _id(value, prefix):
    v = str(value or '').strip()
    if not v:
        return new_id(prefix)
    if len(v) > 40:
        raise ValidationError({'id': 'Id too long'})
    return v


def _snapshot(member: Member):
    hh = member.household
    since = timezone.now() - timedelta(days=400)
    return {
        'household': household_json(hh),
        'me': member.id,
        'members': [member_json(m) for m in hh.members.order_by('id')],
        'floors': [floor_json(f) for f in hh.floors.all()],
        'rooms': [room_json(r) for r in hh.rooms.all()],
        'tasks': [task_json(t) for t in hh.tasks.all()],
        'completions': [completion_json(c) for c in
                        Completion.objects.filter(task__household=hh, completed_at__gte=since)],
    }


def _tokens(user):
    refresh = RefreshToken.for_user(user)
    return {'access': str(refresh.access_token), 'refresh': str(refresh)}


def _user_json(user):
    member = Member.objects.filter(user=user).first()
    return {'id': user.id, 'username': user.username, 'is_superuser': user.is_superuser,
            'memberId': member.id if member else None}


# ---------- Auth ----------

class RegisterThrottle(ScopedRateThrottle):
    scope = 'register'


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([RegisterThrottle])
def register(request):
    """
    Create a login plus a family member. With `inviteCode` the person joins that
    household; otherwise a new household is created (optionally with the sample home).
    """
    username = (request.data.get('username') or '').strip()
    password = request.data.get('password') or ''
    name = (request.data.get('name') or username).strip()[:40]
    invite = (request.data.get('inviteCode') or '').strip().upper()

    if not username:
        return Response({'error': 'Username is required'}, status=400)
    if User.objects.filter(username__iexact=username).exists():
        return Response({'error': 'That username is already taken'}, status=400)
    try:
        validate_password(password)
    except DjangoValidationError as e:
        return Response({'error': ' '.join(e.messages)}, status=400)

    household = None
    if invite:
        household = Household.objects.filter(invite_code=invite).first()
        if not household:
            return Response({'error': "That invite code doesn't match a household"}, status=400)

    with transaction.atomic():
        user = User.objects.create_user(username=username, password=password)
        role = 'adult'
        if household is None:
            household = Household.objects.create(name=(request.data.get('householdName') or 'Our Home').strip()[:80])
            role = 'admin'
        used = set(household.members.values_list('color', flat=True))
        color = next((c for c in COLORS if c not in used), COLORS[household.members.count() % len(COLORS)])
        member = Member.objects.create(id=new_id('m'), household=household, user=user, name=name,
                                       initial=name[:1].upper(), role=role, color=color)
        if role == 'admin':
            if request.data.get('sample'):
                seed_sample(household, member)
            else:
                ensure_default_floors(household)

    return Response({**_tokens(user), 'user': _user_json(user)}, status=201)


@api_view(['GET'])
def current_user(request):
    return Response(_user_json(request.user))


# ---------- Household ----------

@api_view(['GET', 'PATCH'])
def household(request):
    member = _member(request)
    if request.method == 'PATCH':
        name = (request.data.get('name') or '').strip()
        if name:
            member.household.name = name[:80]
            member.household.save(update_fields=['name'])
    return Response(_snapshot(member))


@api_view(['POST'])
def reset_sample(request):
    member = _member(request)
    if member.role != 'admin':
        raise PermissionDenied('Only the household admin can reset it.')
    with transaction.atomic():
        seed_sample(member.household, member)
    return Response(_snapshot(member))


# ---------- Members ----------

@api_view(['POST'])
def add_member(request):
    """Add a family member without a login (e.g. a young kid)."""
    me = _member(request)
    name = (request.data.get('name') or '').strip()[:40]
    if not name:
        raise ValidationError({'name': 'Name is required'})
    role = request.data.get('role') if request.data.get('role') in ('adult', 'kid') else 'kid'
    color = request.data.get('color')
    if color not in COLORS:
        color = COLORS[me.household.members.count() % len(COLORS)]
    age = request.data.get('age')
    m = Member.objects.create(id=_id(request.data.get('id'), 'm'), household=me.household, name=name,
                              initial=name[:1].upper(), role=role, color=color,
                              age=int(age) if str(age or '').isdigit() else None)
    return Response(member_json(m), status=201)


@api_view(['PATCH'])
def update_member(request, pk):
    me = _member(request)
    try:
        m = Member.objects.get(pk=pk, household=me.household)
    except Member.DoesNotExist:
        raise NotFound()
    new_name = str(request.data.get('name') or '').strip()
    if new_name:
        m.name = new_name[:40]
        m.initial = m.name[:1].upper()
    if request.data.get('color') in COLORS:
        m.color = request.data['color']
    if 'photo' in request.data:
        # Your own photo, or (for admins) anyone's, e.g. a kid without a login.
        if m.pk != me.pk and me.role != 'admin':
            raise PermissionDenied("You can only change your own photo.")
        photo = str(request.data.get('photo') or '')
        if photo and not PHOTO_RE.match(photo):
            raise ValidationError({'photo': 'Send a JPEG, PNG or WebP image.'})
        if len(photo) > MAX_PHOTO_CHARS:
            raise ValidationError({'photo': 'That image is too large.'})
        m.photo = photo
    m.save()
    return Response(member_json(m))


# ---------- Floors & rooms ----------

@api_view(['POST'])
def add_floor(request):
    me = _member(request)
    name = (request.data.get('name') or '').strip()[:40]
    if not name:
        raise ValidationError({'name': 'Name is required'})
    f = Floor.objects.create(id=_id(request.data.get('id'), 'f'), household=me.household, name=name,
                             sort_order=me.household.floors.count())
    return Response(floor_json(f), status=201)


@api_view(['PUT', 'DELETE'])
def room(request, pk):
    me = _member(request)
    hh = me.household
    existing = Room.objects.filter(pk=pk).first()
    if existing and existing.household_id != hh.id:
        raise NotFound()
    if request.method == 'DELETE':
        if existing:
            existing.delete()
        return Response(status=204)

    d = request.data
    name = (d.get('name') or '').strip()[:60]
    if not name:
        raise ValidationError({'name': 'Name is required'})
    try:
        floor = Floor.objects.get(pk=d.get('floorId'), household=hh)
    except Floor.DoesNotExist:
        raise ValidationError({'floorId': 'Unknown floor'})
    r = existing or Room(id=_id(pk, 'r'), household=hh, sort_order=hh.rooms.count())
    r.floor = floor
    r.name = name
    r.icon = str(d.get('icon') or 'desk')[:16]
    r.tint = d.get('tint') if d.get('tint') in COLORS else 'sky'
    if isinstance(d.get('sortOrder'), int):
        r.sort_order = d['sortOrder']
    r.save()
    return Response(room_json(r), status=200 if existing else 201)


# ---------- Tasks ----------

@api_view(['PUT', 'DELETE'])
def task(request, pk):
    me = _member(request)
    existing = Task.objects.filter(pk=pk).first()
    if existing and existing.household_id != me.household_id:
        raise NotFound()
    if request.method == 'DELETE':
        if existing:
            existing.archived = True
            existing.save(update_fields=['archived'])
        return Response(status=204)

    t = existing or Task(id=_id(pk, 't'), created_at=timezone.now())
    apply_task_payload(t, request.data, me.household)
    t.save()
    return Response(task_json(t), status=200 if existing else 201)


@api_view(['POST'])
def toggle_task(request, pk):
    """
    Check a task off, or undo a check.
    Body: {memberId?, dayStart (ISO, the device's local midnight), completionId?, sessionId?, add?, undoId?}
    - undoId: remove that one check-off (a task can be checked off several times a day).
    - add: always add a new check-off.
    - neither (older clients): undo today's check if there is one, otherwise add one.
    """
    me = _member(request)
    try:
        t = Task.objects.get(pk=pk, household=me.household)
    except Task.DoesNotExist:
        raise NotFound()
    undo_id = request.data.get('undoId')
    if undo_id:
        removed = t.completions.filter(pk=str(undo_id)).delete()[0]
        return Response({'done': False, 'removedId': str(undo_id) if removed else None})
    if not request.data.get('add'):
        day_start = parse_datetime(request.data.get('dayStart') or '') or timezone.now() - timedelta(hours=24)
        done = t.completions.filter(completed_at__gte=day_start).order_by('-completed_at').first()
        if done:
            done.delete()
            return Response({'done': False, 'removedId': done.id})

    member = me
    if request.data.get('memberId'):
        member = Member.objects.filter(pk=request.data['memberId'], household=me.household).first() or me
    c = Completion.objects.create(
        id=_id(request.data.get('completionId'), 'c'), task=t, member=member,
        completed_at=timezone.now(), minutes=t.estimate_min,
        session_id=str(request.data.get('sessionId') or '')[:40],
    )
    return Response({'done': True, 'completion': completion_json(c)}, status=status.HTTP_201_CREATED)



@api_view(['POST'])
def log_task(request, pk):
    """
    Record that a task was done on a given day (e.g. "I actually did this yesterday").
    Unlike toggle, this always adds a check-off. Body: {completedAt (ISO, not in the future), completionId?}
    """
    me = _member(request)
    try:
        t = Task.objects.get(pk=pk, household=me.household)
    except Task.DoesNotExist:
        raise NotFound()
    when = parse_datetime(str(request.data.get('completedAt') or ''))
    if not when:
        raise ValidationError({'completedAt': 'A date and time is required'})
    if timezone.is_naive(when):
        when = timezone.make_aware(when)
    if when > timezone.now() + timedelta(minutes=5):
        raise ValidationError({'completedAt': "That's in the future"})
    c = Completion.objects.create(
        id=_id(request.data.get('completionId'), 'c'), task=t, member=me,
        completed_at=when, minutes=t.estimate_min,
    )
    return Response({'completion': completion_json(c)}, status=status.HTTP_201_CREATED)

# ---------- Completions ----------

@api_view(['PATCH'])
def update_completion(request, pk):
    """Change when a task was done (e.g. "I actually did this yesterday"). Body: {completedAt: ISO}."""
    me = _member(request)
    try:
        c = Completion.objects.get(pk=pk, task__household=me.household)
    except Completion.DoesNotExist:
        raise NotFound()
    when = parse_datetime(str(request.data.get('completedAt') or ''))
    if not when:
        raise ValidationError({'completedAt': 'A date and time is required'})
    if timezone.is_naive(when):
        when = timezone.make_aware(when)
    if when > timezone.now() + timedelta(minutes=5):
        raise ValidationError({'completedAt': "That's in the future"})
    c.completed_at = when
    c.save(update_fields=['completed_at'])
    return Response(completion_json(c))


@api_view(['POST'])
def change_password(request):
    """Body: {current, new}. Lets people replace a temporary password from the importer."""
    user = request.user
    if not user.check_password(request.data.get('current') or ''):
        return Response({'error': "Your current password isn't right."}, status=400)
    new = request.data.get('new') or ''
    try:
        validate_password(new, user=user)
    except DjangoValidationError as e:
        return Response({'error': ' '.join(e.messages)}, status=400)
    user.set_password(new)
    user.save()
    return Response(status=204)
