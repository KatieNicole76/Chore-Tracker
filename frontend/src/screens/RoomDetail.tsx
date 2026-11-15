import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useData, useToggle } from '../store/store';
import type { Task } from '../domain/types';
import {
  byDays, cleanStatus, completedToday, daysUntilDue, dueChip, formatMin, frequencyLabel, lastDoneShort, maintenanceBucket,
  maintenanceDueCount, maintenanceFor, oneTimeFor, oneTimeLabel, roomCleanScore, upkeepFor,
} from '../domain/schedule';
import { Avatar, Chip, Decor, ProgressBar, RoomIcon, STATUS, Segmented } from '../ui/components';
import { ICON, Icon, ROOM_TINTS } from '../ui/icons';
import { TaskRow } from '../ui/TaskRow';
import { DoneDateSheet } from '../ui/DoneDateSheet';
import { NotFound } from '../ui/NotFound';

type View = 'upkeep' | 'maintenance' | 'todos';

export function RoomDetail() {
  const { roomId } = useParams();
  const data = useData();
  const toggle = useToggle();
  const nav = useNavigate();
  // The open tab lives in the URL (?tab=todos), so coming back from a task keeps you on it.
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab');
  const view: View = tab === 'maintenance' || tab === 'todos' ? tab : 'upkeep';
  const setView = (v: View) => setParams(v === 'upkeep' ? {} : { tab: v }, { replace: true });
  const [editing, setEditing] = useState<Task | null>(null);
  const room = data.rooms.find((r) => r.id === roomId);
  if (!room) return <NotFound what="Room" backTo="/rooms" backLabel="Back to rooms" />;

  const floor = data.floors.find((f) => f.id === room.floorId);
  const upkeep = upkeepFor(room.id, data.tasks).sort((a, b) => byDays(daysUntilDue(a, data.completions), daysUntilDue(b, data.completions)));
  const maint = maintenanceFor(room.id, data.tasks);
  const todos = oneTimeFor(room.id, data.tasks, data.completions);
  const score = roomCleanScore(room.id, data);
  const status = cleanStatus(score);
  const dueCount = upkeep.filter((t) => !completedToday(t.id, data.completions) && daysUntilDue(t, data.completions) <= 0).length;
  const maintDue = maintenanceDueCount(room.id, data);
  const done = (id: string) => !!completedToday(id, data.completions);
  const member = (id: string | null) => (id ? data.members.find((m) => m.id === id) : null);
  /** " · last Mon" (skipped when it was done today; the chip already says so). */
  const lastDone = (id: string) => {
    if (done(id)) return '';
    const v = lastDoneShort(id, data.completions);
    return v === 'never' ? '' : ` · last ${v}`;
  };
  /** Done chip: tap to change which day it was done. */
  const doneChip = (t: Task, label: string) => (
    <button className="chip chip-btn" onClick={() => setEditing(t)} aria-label={`${label}. Change the day ${t.name} was done`}>
      {label}
    </button>
  );
  const addTo = (type: string) => `/tasks/new?room=${room.id}&type=${type}`;

  return (
    <div className="screen compact" style={{ paddingTop: 14 }}>
      <Decor size={240} color={ROOM_TINTS[room.tint].fill} opacity={0.6} style={{ top: -120, right: -80 }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button className="icon-btn" style={{ marginLeft: -10 }} aria-label="Back to rooms" onClick={() => nav('/rooms')}><Icon d={ICON.back} /></button>
        <Link className="icon-btn" aria-label="Edit room" to={`/rooms/${room.id}/edit`}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>
        </Link>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: -6 }}>
        <RoomIcon room={room} size={52} iconSize={28} radius={18} />
        <div>
          <h1 className="title" style={{ lineHeight: 1.05 }}>{room.name}</h1>
          <div style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 700 }}>{floor?.name}</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: 10 }}>
        <div className="tile" style={{ justifyContent: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: 13, fontWeight: 800 }}>Clean</span>
            <span className="h" style={{ fontSize: 22 }}>{score}%</span>
          </div>
          <ProgressBar pct={score} color={STATUS[status].fill} />
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            {dueCount} upkeep {dueCount === 1 ? 'task' : 'tasks'} due
          </div>
        </div>
        <div className="tile" style={{ alignItems: 'center', justifyContent: 'center', gap: 4, textAlign: 'center' }}
          role="group" aria-label={`${maintDue} maintenance ${maintDue === 1 ? 'task' : 'tasks'} due`}>
          <span style={{ fontSize: 13, fontWeight: 800 }}>Maintenance</span>
          <span className="h" aria-hidden="true" style={{ fontSize: 40, lineHeight: 1, color: 'var(--lilac-ink)' }}>{maintDue}</span>
        </div>
      </div>

      <Segmented label="Task type" value={view} onChange={setView} options={[
        { id: 'upkeep', label: `Upkeep · ${upkeep.length}` },
        { id: 'maintenance', label: `Maintenance · ${maint.length}` },
        { id: 'todos', label: `To-dos · ${todos.length}` },
      ]} />

      {view === 'upkeep' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', padding: '4px 0' }}>
          {upkeep.map((t) => {
            const chip = dueChip(t, data.completions);
            const d = done(t.id);
            return (
              <TaskRow key={t.id} name={t.name} meta={`${t.estimateMin} min · ${frequencyLabel(t.frequency)}${lastDone(t.id)}`} done={d}
                onToggle={() => toggle(t.id)} editTo={`/tasks/${t.id}`} pad="3px 4px 3px 4px"
                trailing={d ? undefined : <Chip tone={chip.tone}>{chip.label}</Chip>}
                aside={d ? doneChip(t, chip.label) : undefined} />
            );
          })}
          <Link to={addTo('upkeep')} className="add-link"><Icon d={ICON.plus} />Add upkeep task</Link>
        </div>
      )}

      {view === 'maintenance' && <>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', padding: '4px 0' }}>
          {maint.map((t) => {
            const d = done(t.id);
            const now = maintenanceBucket(t, data.completions) === 'now';
            return (
              <TaskRow key={t.id} name={t.name} meta={`${formatMin(t.estimateMin)}${lastDone(t.id)}`} done={d}
                onToggle={() => toggle(t.id)} editTo={`/tasks/${t.id}`}
                trailing={<>{!d && <Chip tone={now ? 'ready' : 'later'}>{now ? 'Ready' : 'Later'}</Chip>}{t.ownerId && <Avatar member={member(t.ownerId)} />}</>}
                aside={d ? doneChip(t, 'Done today') : undefined} />
            );
          })}
          <Link to={addTo('maintenance')} className="add-link" style={{ color: 'var(--lilac-ink)' }}><Icon d={ICON.plus} />Add maintenance</Link>
        </div>
      </>}

      {view === 'todos' && <>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', padding: '4px 0' }}>
          {todos.map((t) => {
            const d = done(t.id);
            const label = oneTimeLabel(t);
            return (
              <TaskRow key={t.id} name={t.name} meta={formatMin(t.estimateMin)} done={d}
                onToggle={() => toggle(t.id)} editTo={`/tasks/${t.id}`}
                trailing={<>{!d && t.when.kind !== 'none' && <Chip tone="due">{label}</Chip>}{t.ownerId && <Avatar member={member(t.ownerId)} />}</>}
                aside={d ? doneChip(t, 'Done today') : undefined} />
            );
          })}
          <Link to={addTo('oneTime')} className="add-link" style={{ color: 'var(--butter-ink)' }}><Icon d={ICON.plus} />Add a to-do</Link>
        </div>
      </>}

      {editing && (() => {
        const c = completedToday(editing.id, data.completions);
        return c ? <DoneDateSheet completion={c} taskName={editing.name} onClose={() => setEditing(null)} /> : null;
      })()}
    </div>
  );
}
