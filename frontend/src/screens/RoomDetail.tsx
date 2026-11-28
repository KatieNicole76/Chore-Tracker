import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCheckOffs, useData } from '../store/store';
import type { Task } from '../domain/types';
import {
  byDays, cleanStatus, completedToday, daysUntilDue, dueChip, formatMin, frequencyLabel, futureLabel, lastDoneShort,
  maintenanceDueCount, maintenanceFor, oneTimeFor, oneTimeLabel, roomCleanScore, upkeepFor,
} from '../domain/schedule';
import { Avatar, Chip, type ChipTone, Decor, ProgressBar, RoomIcon, STATUS, Segmented } from '../ui/components';
import { ICON, Icon, ROOM_TINTS } from '../ui/icons';
import { TaskRow } from '../ui/TaskRow';
import { DoneDateSheet } from '../ui/DoneDateSheet';
import { NotFound } from '../ui/NotFound';

type View = 'upkeep' | 'maintenance' | 'todos';
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function RoomDetail() {
  const { roomId } = useParams();
  const data = useData();
  const checks = useCheckOffs();
  const toggle = checks.toggle;
  const nav = useNavigate();
  // The open tab lives in the URL (?tab=todos), so coming back from a task keeps you on it.
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab');
  const view: View = tab === 'maintenance' || tab === 'todos' ? tab : 'upkeep';
  const setView = (v: View) => setParams(v === 'upkeep' ? {} : { tab: v }, { replace: true });
  // Date sheet: move today's check-off (done chip) or mark done on a chosen day (due chip).
  const [sheet, setSheet] = useState<{ task: Task; log: boolean } | null>(null);
  const room = data.rooms.find((r) => r.id === roomId);
  if (!room) return <NotFound what="Room" backTo="/rooms" backLabel="Back to rooms" />;

  const floor = data.floors.find((f) => f.id === room.floorId);
  const upkeep = upkeepFor(room.id, data.tasks).sort((a, b) => byDays(daysUntilDue(a, data.completions), daysUntilDue(b, data.completions)));
  const maint = maintenanceFor(room.id, data.tasks).sort((a, b) => byDays(daysUntilDue(a, data.completions), daysUntilDue(b, data.completions)));
  const todos = oneTimeFor(room.id, data.tasks, data.completions, checks.isChecked);
  const score = roomCleanScore(room.id, data);
  const status = cleanStatus(score);
  const dueCount = upkeep.filter((t) => !completedToday(t.id, data.completions) && daysUntilDue(t, data.completions) <= 0).length;
  const maintDue = maintenanceDueCount(room.id, data);
  // Checked only while you're on this screen; come back and it can be checked off again.
  const done = checks.isChecked;
  const member = (id: string | null) => (id ? data.members.find((m) => m.id === id) : null);
  /** " · last Mon" (skipped while it's checked here; the chip already says so). */
  const lastDone = (id: string) => {
    if (done(id)) return '';
    const v = lastDoneShort(id, data.completions);
    return v === 'never' ? '' : ` · last ${v}`;
  };
  /** Done chip: tap to change which day it was done. */
  const doneChip = (t: Task, label: string) => (
    <button className="chip chip-btn" onClick={() => setSheet({ task: t, log: false })} aria-label={`${label}. Change the day ${t.name} was done`}>
      {label}
    </button>
  );
  /** Due chip (not done yet): tap to mark it done on a day you pick. */
  const dueChip_ = (t: Task, tone: ChipTone, label: string) => (
    <Chip tone={tone} onClick={() => setSheet({ task: t, log: true })} label={`${label}. Mark ${t.name} done on a day you pick`}>{label}</Chip>
  );
  /**
   * The chip beside a task that isn't checked on this screen: green if it was done today,
   * red if it's due today, grey otherwise. Tap it to mark it done on a day you pick.
   */
  const sideChip = (t: Task, dueToday: boolean, label: string) => {
    if (completedToday(t.id, data.completions)) return dueChip_(t, 'done', 'Done today');
    return dueChip_(t, dueToday ? 'care' : 'later', dueToday ? 'Due today' : label);
  };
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
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="title" style={{ lineHeight: 1.05 }}>{room.name}</h1>
          <div style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 700 }}>{floor?.name}</div>
        </div>
        <Link to={`/clean?room=${room.id}`} className="btn pill" style={{ flex: 'none' }}>
          <Icon d={ICON.sparkleOne} size={16} />Clean room
        </Link>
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
          {/* A lone "1" looks right-heavy (its flag sticks out left), so nudge it to look centered. */}
          <span className="h" aria-hidden="true" style={{ fontSize: 40, lineHeight: 1, color: 'var(--lilac-ink)', transform: maintDue === 1 ? 'translateX(-0.06em)' : undefined }}>{maintDue}</span>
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
                aside={d ? doneChip(t, 'Done today') : sideChip(t, chip.tone === 'due', chip.label)} />
            );
          })}
          <Link to={addTo('upkeep')} className="add-link"><Icon d={ICON.plus} />Add upkeep task</Link>
        </div>
      )}

      {view === 'maintenance' && <>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', padding: '4px 0' }}>
          {maint.map((t) => {
            const d = done(t.id);
            const days = daysUntilDue(t, data.completions);
            return (
              <TaskRow key={t.id} name={t.name} meta={`${formatMin(t.estimateMin)}${lastDone(t.id)}`} done={d}
                onToggle={() => toggle(t.id)} editTo={`/tasks/${t.id}`}
                trailing={t.ownerId ? <Avatar member={member(t.ownerId)} /> : undefined}
                aside={d ? doneChip(t, 'Done today') : sideChip(t, days <= 0, capitalize(futureLabel(t, data.completions).replace('about ', '')))} />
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
                trailing={t.ownerId ? <Avatar member={member(t.ownerId)} /> : undefined}
                aside={d ? doneChip(t, 'Done today') : t.when.kind !== 'none' ? sideChip(t, label === 'Today', label) : undefined} />
            );
          })}
          <Link to={addTo('oneTime')} className="add-link" style={{ color: 'var(--butter-ink)' }}><Icon d={ICON.plus} />Add a to-do</Link>
        </div>
      </>}

      {sheet && (() => {
        const close = () => setSheet(null);
        if (sheet.log) return <DoneDateSheet taskId={sheet.task.id} taskName={sheet.task.name} onClose={close} />;
        const id = checks.completionId(sheet.task.id);
        const c = id ? data.completions.find((x) => x.id === id) : undefined;
        return c ? <DoneDateSheet completion={c} taskName={sheet.task.name} onClose={close} /> : null;
      })()}
    </div>
  );
}
