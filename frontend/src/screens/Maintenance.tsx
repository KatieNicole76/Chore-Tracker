import { Link, useSearchParams } from 'react-router-dom';
import { useData, useToggle } from '../store/store';
import type { MaintenanceTask, OneTimeTask, Priority } from '../domain/types';
import {
  byDays, completedToday, daysUntilDue, formatMin, futureLabel, maintenanceBucket, maintenanceFor, oneTimeFor, oneTimeLabel,
} from '../domain/schedule';
import { Decor, RoomIcon, Segmented } from '../ui/components';
import { ICON, Icon } from '../ui/icons';
import { TaskRow } from '../ui/TaskRow';

type View = 'now' | 'future' | 'once';

const LEVELS: { key: Priority; title: string; label: string; dot: string; bg: string; ink: string }[] = [
  { key: 'high', title: 'High priority', label: 'High', dot: 'var(--care)', bg: 'var(--blush-tint)', ink: 'var(--blush-ink)' },
  { key: 'medium', title: 'Medium priority', label: 'Medium', dot: 'var(--due)', bg: 'var(--butter-tint)', ink: 'var(--butter-ink)' },
  { key: 'low', title: 'Low priority', label: 'Low', dot: 'var(--clean)', bg: 'var(--mint-tint)', ink: 'var(--mint-ink)' },
];

export function Maintenance() {
  const data = useData();
  const toggle = useToggle();
  const [params, setParams] = useSearchParams();
  const view = (params.get('tab') as View) || 'now';
  const setView = (v: View) => setParams(v === 'now' ? {} : { tab: v }, { replace: true });

  const maint = maintenanceFor(null, data.tasks).sort((a, b) => byDays(daysUntilDue(a, data.completions), daysUntilDue(b, data.completions)));
  const now = maint.filter((t) => maintenanceBucket(t, data.completions) === 'now');
  const future = maint.filter((t) => maintenanceBucket(t, data.completions) === 'future');
  const once = oneTimeFor(null, data.tasks, data.completions);
  const done = (id: string) => !!completedToday(id, data.completions);

  const row = (t: MaintenanceTask | OneTimeTask) => {
    const room = data.rooms.find((r) => r.id === t.roomId)!;
    let meta = `${room.name} · ${formatMin(t.estimateMin)}`;
    if (t.type === 'maintenance' && view === 'future') meta += ` · ${futureLabel(t, data.completions)}`;
    if (t.type === 'oneTime' && t.when.kind !== 'none') meta += ` · ${oneTimeLabel(t).replace(/^(This week|Today|By)/, (m) => m.toLowerCase())}`;
    return (
      <TaskRow key={t.id} name={t.name} meta={meta} done={done(t.id)} onToggle={() => toggle(t.id)} editTo={`/tasks/${t.id}`} pad="2px 8px 2px 4px"
        trailing={<RoomIcon room={room} size={36} iconSize={18} />} />
    );
  };

  return (
    <div className="screen compact">
      <Decor size={200} color="var(--lilac-tint)" style={{ top: -90, right: -60 }} />
      <Decor size={60} color="var(--cream)" style={{ top: 70, right: 90 }} />
      <header><h1 className="title">Maintenance</h1></header>

      <Segmented label="List" value={view} onChange={setView} options={[
        { id: 'now', label: `Now · ${now.length}` },
        { id: 'future', label: `Future · ${future.length}` },
        { id: 'once', label: `One-time · ${once.length}` },
      ]} />

      {view !== 'once' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ padding: '4px 0' }}>
            {(view === 'now' ? now : future).map(row)}
            {(view === 'now' ? now : future).length === 0 && <div className="meta" style={{ padding: '14px 16px' }}>Nothing here right now.</div>}
          </div>
          <Link to="/tasks/new?type=maintenance" className="add-link" style={{ color: 'var(--lilac-ink)' }}><Icon d={ICON.plus} />Add maintenance</Link>
        </div>
      )}

      {view === 'once' && <>
        <div style={{ display: 'flex', gap: 8 }}>
          {LEVELS.map((l) => (
            <div key={l.key} style={{ flex: 1, borderRadius: 16, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 2, background: l.bg }}>
              <span className="h" style={{ fontSize: 24, color: l.ink }}>{once.filter((t) => t.priority === l.key && !done(t.id)).length}</span>
              <span style={{ fontSize: 12, fontWeight: 800, color: l.ink }}>{l.label}</span>
            </div>
          ))}
        </div>
        {LEVELS.map((l) => {
          const rows = once.filter((t) => t.priority === l.key);
          if (rows.length === 0) return null;
          return (
            <div key={l.key} className="card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', background: l.bg }}>
                <span className="dot" style={{ background: l.dot }} />
                <h2 className="h" style={{ fontSize: 17, flex: 1, color: l.ink }}>{l.title}</h2>
                <span style={{ fontSize: 13, fontWeight: 800, color: l.ink }}>{rows.filter((t) => !done(t.id)).length} left</span>
              </div>
              <div style={{ padding: '4px 0' }}>{rows.map(row)}</div>
            </div>
          );
        })}
        <Link to="/tasks/new?type=oneTime" className="add-link"
          style={{ minHeight: 50, borderRadius: 18, background: '#fff', border: '1.5px solid var(--line)', color: 'var(--butter-ink)' }}>
          <Icon d={ICON.plus} />Add a to-do
        </Link>
      </>}
    </div>
  );
}
