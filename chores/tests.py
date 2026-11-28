import tempfile
from io import StringIO
from pathlib import Path

from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import Completion, Household, Member, Room, Task


class ApiTests(APITestCase):
    def register(self, username='alex', **extra):
        res = self.client.post('/api/register/', {'username': username, 'password': 'tidy-house-42', 'name': username.title(), **extra}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()

    def auth(self, tokens):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

    def test_register_with_sample_and_snapshot(self):
        self.auth(self.register(sample=True))
        snap = self.client.get('/api/household/').json()
        self.assertEqual(len(snap['rooms']), 8)
        self.assertEqual(len(snap['floors']), 2)
        self.assertTrue(any(t['type'] == 'oneTime' for t in snap['tasks']))
        self.assertTrue(snap['completions'])
        self.assertEqual(snap['members'][0]['role'], 'admin')

    def test_join_with_invite_code(self):
        self.auth(self.register())
        code = self.client.get('/api/household/').json()['household']['inviteCode']
        self.client.credentials()
        self.auth(self.register('jordan', inviteCode=code))
        snap = self.client.get('/api/household/').json()
        self.assertEqual(len(snap['members']), 2)
        self.assertEqual(Household.objects.count(), 1)

    def test_toggle_creates_then_removes_completion(self):
        self.auth(self.register(sample=True))
        task = Task.objects.filter(type='upkeep').first()
        day_start = timezone.now().replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
        Completion.objects.filter(task=task).delete()
        res = self.client.post(f'/api/tasks/{task.id}/toggle/', {'dayStart': day_start, 'completionId': 'c_test'}, format='json')
        self.assertTrue(res.json()['done'])
        self.assertTrue(Completion.objects.filter(pk='c_test').exists())
        res = self.client.post(f'/api/tasks/{task.id}/toggle/', {'dayStart': day_start}, format='json')
        self.assertFalse(res.json()['done'])
        self.assertFalse(Completion.objects.filter(pk='c_test').exists())

    def test_toggle_add_allows_repeat_check_offs_and_undo_removes_one(self):
        self.auth(self.register(sample=True))
        task = Task.objects.filter(type='upkeep').first()
        Completion.objects.filter(task=task).delete()
        url = f'/api/tasks/{task.id}/toggle/'
        self.assertTrue(self.client.post(url, {'add': True, 'completionId': 'c_one'}, format='json').json()['done'])
        self.assertTrue(self.client.post(url, {'add': True, 'completionId': 'c_two'}, format='json').json()['done'])
        self.assertEqual(Completion.objects.filter(task=task).count(), 2)
        res = self.client.post(url, {'undoId': 'c_one'}, format='json').json()
        self.assertFalse(res['done'])
        self.assertEqual(list(Completion.objects.filter(task=task).values_list('id', flat=True)), ['c_two'])

    def test_task_upsert_and_upkeep_never_assigned(self):
        self.auth(self.register(sample=True))
        snap = self.client.get('/api/household/').json()
        room, me = snap['rooms'][0]['id'], snap['me']
        body = {'type': 'upkeep', 'name': 'Wipe door handles', 'roomId': room, 'estimateMin': 5,
                'frequency': {'kind': 'every', 'n': 2, 'unit': 'weeks'}, 'ownerId': me}
        res = self.client.put('/api/tasks/t_new/', body, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.assertIsNone(Task.objects.get(pk='t_new').owner)
        body = {'type': 'oneTime', 'name': 'Fix door', 'roomId': room, 'estimateMin': 15,
                'priority': 'high', 'when': {'kind': 'none'}, 'ownerId': me}
        res = self.client.put('/api/tasks/t_new/', body, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['ownerId'], me)

    def test_other_household_is_hidden(self):
        self.auth(self.register('alex', sample=True))
        task_id = Task.objects.first().id
        self.client.credentials()
        self.auth(self.register('sam'))
        self.assertEqual(self.client.post(f'/api/tasks/{task_id}/toggle/', {}, format='json').status_code, 404)
        self.assertEqual(self.client.put(f'/api/tasks/{task_id}/', {'type': 'upkeep'}, format='json').status_code, 404)
        self.assertEqual(self.client.get('/api/household/').json()['rooms'], [])

    def test_change_completion_date(self):
        self.auth(self.register(sample=True))
        c = Completion.objects.order_by('-completed_at').first()
        earlier = (timezone.now() - timezone.timedelta(days=2)).replace(microsecond=0)
        res = self.client.patch(f'/api/completions/{c.id}/', {'completedAt': earlier.isoformat()}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        c.refresh_from_db()
        self.assertEqual(c.completed_at, earlier)
        future = (timezone.now() + timezone.timedelta(days=1)).isoformat()
        self.assertEqual(self.client.patch(f'/api/completions/{c.id}/', {'completedAt': future}, format='json').status_code, 400)

    def test_photo_and_household_name(self):
        self.auth(self.register(sample=True))
        snap = self.client.get('/api/household/').json()
        me = snap['me']
        photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='
        res = self.client.patch(f'/api/members/{me}/', {'photo': photo}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['photo'], photo)
        bad = self.client.patch(f'/api/members/{me}/', {'photo': 'javascript:alert(1)'}, format='json')
        self.assertEqual(bad.status_code, 400)
        self.assertNotIn('photo', self.client.patch(f'/api/members/{me}/', {'photo': ''}, format='json').json())
        res = self.client.patch('/api/household/', {'name': 'The Burrow'}, format='json')
        self.assertEqual(res.json()['household']['name'], 'The Burrow')

    def test_requires_login(self):
        self.assertEqual(self.client.get('/api/household/').status_code, 401)


class ImportHouseholdTests(APITestCase):
    EXAMPLE = Path(__file__).resolve().parent.parent / 'household.example.yaml'

    def run_import(self, *args):
        out = StringIO()
        call_command('import_household', str(self.EXAMPLE), *args, stdout=out)
        return out.getvalue()

    def test_dry_run_saves_nothing(self):
        self.run_import('--dry-run')
        self.assertEqual(Household.objects.count(), 0)

    def test_import_and_reimport_without_duplicates(self):
        out = self.run_import()
        self.assertIn('Invite code', out)
        hh = Household.objects.get()
        self.assertEqual(hh.members.count(), 4)
        self.assertEqual(Room.objects.filter(household=hh).count(), 5)
        tasks = Task.objects.filter(household=hh).count()
        oven = Task.objects.get(name='Deep clean oven')
        self.assertEqual((oven.freq_kind, oven.freq_n, oven.freq_unit, oven.estimate_min), ('every', 6, 'months', 60))
        self.assertEqual(oven.owner.name, 'Jordan')
        self.assertTrue(oven.completions.exists())
        self.assertEqual(Task.objects.get(name='Drop off donations').when_kind, 'date')
        self.assertIsNotNone(Member.objects.get(name='Alex').user)
        self.assertIsNone(Member.objects.get(name='Leo').user)

        self.run_import()
        self.assertEqual(Household.objects.count(), 1)
        self.assertEqual(Task.objects.filter(household=hh).count(), tasks)
        self.assertEqual(oven.completions.count(), 1)

    def test_bad_value_is_reported(self):
        with tempfile.NamedTemporaryFile('w', suffix='.yaml', delete=False, encoding='utf-8') as f:
            f.write(
                'members:\n'
                '  - {name: Sam, role: admin, username: sam}\n'
                'rooms:\n'
                '  - name: Den\n'
                '    upkeep:\n'
                '      - {name: Dust, every: sometimes}\n'
            )
        from django.core.management.base import CommandError
        with self.assertRaisesMessage(CommandError, 'every: sometimes'):
            call_command('import_household', f.name, stdout=StringIO())
        self.assertEqual(Household.objects.count(), 0)


class PasswordTests(APITestCase):
    def test_change_password(self):
        res = self.client.post('/api/register/', {'username': 'pat', 'password': 'tidy-house-42'}, format='json')
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.json()['access']}")
        self.assertEqual(self.client.post('/api/users/me/password/', {'current': 'nope', 'new': 'sparkly-home-77'}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/users/me/password/', {'current': 'tidy-house-42', 'new': 'sparkly-home-77'}, format='json').status_code, 204)
        self.client.credentials()
        self.assertEqual(self.client.post('/api/token/', {'username': 'pat', 'password': 'sparkly-home-77'}, format='json').status_code, 200)


class StaySignedInTests(APITestCase):
    def test_refresh_hands_out_a_new_long_lived_refresh_token(self):
        res = self.client.post('/api/register/', {'username': 'robin', 'password': 'tidy-house-42'}, format='json')
        first = res.json()['refresh']
        renewed = self.client.post('/api/token/refresh/', {'refresh': first}, format='json').json()
        self.assertIn('access', renewed)
        self.assertIn('refresh', renewed)
        self.assertNotEqual(renewed['refresh'], first)
        # The new refresh token works too (the app keeps chaining these).
        again = self.client.post('/api/token/refresh/', {'refresh': renewed['refresh']}, format='json')
        self.assertEqual(again.status_code, 200)
        self.assertEqual(self.client.post('/api/token/refresh/', {'refresh': 'nonsense'}, format='json').status_code, 401)


class SampleHistoryTests(APITestCase):
    def test_sample_home_does_not_credit_anyone_with_work(self):
        res = self.client.post('/api/register/', {'username': 'casey', 'password': 'tidy-house-42', 'sample': True}, format='json')
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.json()['access']}")
        snap = self.client.get('/api/household/').json()
        self.assertTrue(snap['completions'])
        # Every sample completion is tagged as starting data, and there is at most one per chore.
        self.assertEqual({c.get('sessionId') for c in snap['completions']}, {'sample'})
        task_ids = [c['taskId'] for c in snap['completions']]
        self.assertEqual(len(task_ids), len(set(task_ids)))

    def test_real_check_off_is_not_tagged(self):
        res = self.client.post('/api/register/', {'username': 'casey', 'password': 'tidy-house-42', 'sample': True}, format='json')
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.json()['access']}")
        task = Task.objects.filter(type='oneTime').first()
        day_start = timezone.now().replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
        out = self.client.post(f'/api/tasks/{task.id}/toggle/', {'dayStart': day_start}, format='json').json()
        self.assertNotIn('sessionId', out['completion'])


class LogTaskTests(APITestCase):
    def test_log_a_check_off_on_an_earlier_day(self):
        res = self.client.post('/api/register/', {'username': 'drew', 'password': 'tidy-house-42', 'sample': True}, format='json')
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.json()['access']}")
        task = Task.objects.filter(type='upkeep').first()
        yesterday = (timezone.now() - timezone.timedelta(days=1)).replace(microsecond=0)
        out = self.client.post(f'/api/tasks/{task.id}/log/', {'completedAt': yesterday.isoformat(), 'completionId': 'c_log'}, format='json')
        self.assertEqual(out.status_code, 201, out.content)
        c = Completion.objects.get(pk='c_log')
        self.assertEqual(c.completed_at, yesterday)
        self.assertEqual(c.session_id, '')  # real work, counts on the Family screen
        future = (timezone.now() + timezone.timedelta(days=2)).isoformat()
        self.assertEqual(self.client.post(f'/api/tasks/{task.id}/log/', {'completedAt': future}, format='json').status_code, 400)
