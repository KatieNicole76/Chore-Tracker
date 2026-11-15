"""
Homes created with "Start with sample rooms and chores" before this fix got a week of
made-up check-offs credited to the person who created the home, so the Family screen
showed dozens of tasks they never did.

The sample seed always created those at an exact hour (e.g. 18:00:00.000000), while real
check-offs from the app are stamped with the current time (seconds and microseconds), so
untagged completions at an exact hour are the sample ones. Tag them as starting data so
they still set each chore's "last done" date but no longer count as anyone's work.
"""
from django.db import migrations


def tag_sample_history(apps, schema_editor):
    Completion = apps.get_model('chores', 'Completion')
    ids = [
        c.pk for c in Completion.objects.filter(session_id='').only('pk', 'completed_at').iterator()
        if c.completed_at.minute == 0 and c.completed_at.second == 0 and c.completed_at.microsecond == 0
    ]
    for start in range(0, len(ids), 500):
        Completion.objects.filter(pk__in=ids[start:start + 500]).update(session_id='sample')


class Migration(migrations.Migration):
    dependencies = [('chores', '0003_member_photo')]
    operations = [migrations.RunPython(tag_sample_history, migrations.RunPython.noop)]
