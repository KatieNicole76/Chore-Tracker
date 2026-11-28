import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCheckOffs, useData } from '../store/store';
import type { Task } from '../domain/types';
import {
  daysUntilDue, formatMin, homeCleanScore, maintenanceBucket, maintenanceFor, oneTimeFor, oneTimeLabel, upkeepFor,
} from '../domain/schedule';
import { Avatar, Decor, HouseIllustration, RoomIcon } from '../ui/components';
import { ICON, Icon } from '../ui/icons';
import { TaskRow } from '../ui/TaskRow';

type Key = 'today' | 'maint' | 'todos';
const OPEN_KEY = 'our-home:today-open';
const DEFAULT_OPEN: Record<Key, boolean> = { today: true, maint: false, todos: false };

export function Today() {
  const data = useData();
  const checks = useCheckOffs();
  // Which sections are open is remembered while you move around the app (and across reloads).
  const [open, setOpenState] = useState<Record<Key, boolean>>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(OPEN_KEY) || 'null');
      if (saved && typeof saved === 'object') return { ...DEFAULT_OPEN, ...saved };
    } catch { /* ignore */ }
    return DEFAULT_OPEN;
  });
  const setOpen = (next: Record<Key, boolean>) => {
    setOpenState(next);
    try { sessionStorage.setItem(OPEN_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };
  const me = data.members.find((m) => m.id === data.meId);
  const roomOf = (t: Task) => data.rooms.find((r) => r.id === t.roomId)!;

  // Rows that were just checked: they play the celebration, then slide away.
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);
  const checkOff = (id: string) => {
    checks.toggle(id);
    setLeaving((s) => new Set(s).add(id));
    timers.current.push(window.setTimeout(() => {
      setLeaving((s) => { const n = new Set(s); n.delete(id); return n; });
    }, 1300));
  };
  // A checked row stays just long enough to celebrate, then leaves; next time it can be checked off again.
  const isDone = (t: Task) => leaving.has(t.id);
  const visible = (t: Task) => !checks.isChecked(t.id) || leaving.has(t.id);

  const todayList = data.rooms.flatMap((r) => upkeepFor(r.id, data.tasks))
    .filter((t) => daysUntilDue(t, data.completions) <= 0);
  const maint = maintenanceFor(null, data.tasks).filter((t) => leaving.has(t.id) || maintenanceBucket(t, data.completions) === 'now');
  const todos = oneTimeFor(null, data.tasks, data.completions, (id) => leaving.has(id))
    .sort((a, b) => ['high', 'medium', 'low'].indexOf(a.priority) - ['high', 'medium', 'low'].indexOf(b.priority));

  const openToday = todayList.filter((t) => !isDone(t));
  const score = homeCleanScore(data);

  // Today's list is shown by room: each room with something still due, in floor then room order.
  const floorOrder = (floorId: string) => data.floors.find((f) => f.id === floorId)?.sortOrder ?? 0;
  const todayRooms = [...data.rooms]
    .sort((a, b) => floorOrder(a.floorId) - floorOrder(b.floorId) || a.sortOrder - b.sortOrder)
    .map((room) => {
      const due = openToday.filter((t) => t.roomId === room.id);
      return { room, count: due.length, mins: due.reduce((n, t) => n + t.estimateMin, 0) };
    })
    .filter((r) => r.count > 0);

  const sections: { key: Key; title: string; icon: string; tint: string; ink: string; word: string; items: Task[]; more: string; moreLabel: string }[] = [
    { key: 'today', title: "Today's list", icon: ICON.sun, tint: 'var(--mint-tint)', ink: 'var(--mint-ink)', word: 'upkeep', items: todayList, more: '/rooms', moreLabel: 'See all rooms' },
    { key: 'maint', title: 'Maintenance', icon: ICON.clip, tint: 'var(--lilac-tint)', ink: 'var(--lilac-ink)', word: 'ready', items: maint, more: '/maintenance', moreLabel: 'All maintenance' },
    { key: 'todos', title: 'To-dos', icon: ICON.list, tint: 'var(--butter-tint)', ink: 'var(--butter-ink)', word: 'one-time', items: todos, more: '/maintenance?tab=once', moreLabel: 'All to-dos' },
  ];

  return (
    <div className="screen">
      <Decor size={220} color="var(--blush-tint)" opacity={0.55} style={{ top: -110, right: -70 }} />
      <Decor size={140} color="var(--mint-tint)" opacity={0.7} style={{ top: 300, left: -80 }} />
      <Decor size={180} color="var(--lilac-tint)" opacity={0.6} style={{ top: 560, right: -90 }} />
      <Decor size={120} color="var(--butter-tint)" opacity={0.7} style={{ bottom: 260, left: -60 }} />
      <Decor size={160} color="var(--sky-tint)" opacity={0.6} style={{ bottom: 40, right: -70 }} />

      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="h" style={{ fontSize: 21 }}>{data.household.name}</span>
        </div>
        <Link to="/settings" aria-label="Settings"><Avatar member={me} size={44} /></Link>
      </header>

      <section style={{ position: 'relative', overflow: 'hidden', borderRadius: 28, background: 'var(--mint-tint)', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--mint-ink)' }}>Home is</span>
            <span className="display">{score}% clean</span>
            <span style={{ fontSize: 14, color: '#3D4B45', marginTop: 4 }}>
              {openToday.length} tasks today · about {formatMin(openToday.reduce((n, t) => n + t.estimateMin, 0))}
            </span>
          </div>
          <div style={{ marginRight: 8 }}><HouseIllustration width={136} height={114} /></div>
        </div>
        <Link to={data.session ? '/clean/session' : '/clean'} className="btn" style={{ minHeight: 50, fontSize: 16 }}>
          <Icon d={ICON.sparkle} />{data.session ? 'Back to cleaning' : 'Start cleaning'}
        </Link>
      </section>

      {sections.map((sec) => {
        const isOpen = open[sec.key];
        const left = sec.items.filter((t) => !isDone(t));
        const mins = left.reduce((n, t) => n + t.estimateMin, 0);
        return (
          <section key={sec.key} className="card" style={{ display: 'flex', flexDirection: 'column', padding: '4px 8px' }}>
            <button onClick={() => setOpen({ ...open, [sec.key]: !isOpen })} aria-expanded={isOpen}
              style={{ width: '100%', minHeight: 52, border: 0, background: 'none', padding: '0 4px', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}>
              <span className="ri" style={{ width: 32, height: 32, borderRadius: 11, background: sec.tint, color: sec.ink }}><Icon d={sec.icon} size={17} /></span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span className="h" style={{ fontSize: 18 }}>{sec.title}</span>
                <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>
                  {left.length === 0 ? 'All done' : `${left.length} ${sec.word} · about ${formatMin(mins)}`}
                </span>
              </span>
              <span style={{ minWidth: 24, height: 24, padding: '0 7px', borderRadius: 999, fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: sec.tint, color: sec.ink }}>{left.length}</span>
              <Icon d={ICON.down} size={20} className={'chev' + (isOpen ? ' up' : '')} style={{ color: 'var(--muted)' }} />
            </button>
            {isOpen && sec.key === 'today' && (
              <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1.5px solid var(--divider)', padding: '4px 0' }}>
                {todayRooms.map(({ room, count, mins }) => (
                  <Link key={room.id} to={`/rooms/${room.id}`}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 56, padding: '4px 6px', color: 'inherit' }}>
                    <RoomIcon room={room} />
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span className="task-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{room.name}</span>
                      <span className="meta">{count} {count === 1 ? 'task' : 'tasks'} due · about {formatMin(mins)}</span>
                    </span>
                    <span style={{ minWidth: 24, height: 24, padding: '0 7px', borderRadius: 999, fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: sec.tint, color: sec.ink }}>{count}</span>
                    <Icon d={ICON.right} size={18} style={{ color: 'var(--muted)' }} />
                  </Link>
                ))}
                {todayRooms.length === 0 && (
                  <div className="meta" style={{ padding: '10px 12px' }}>All caught up for today. Nice work!</div>
                )}
                <Link to={sec.more} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44, padding: '0 10px', fontSize: 13, fontWeight: 800, color: sec.ink }}>
                  {sec.moreLabel}<Icon d={ICON.right} size={16} />
                </Link>
              </div>
            )}
            {isOpen && sec.key !== 'today' && (
              <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1.5px solid var(--divider)', padding: '4px 0' }}>
                {sec.items.filter(visible).map((t) => {
                  const room = roomOf(t);
                  const owner = t.type !== 'upkeep' && t.ownerId ? data.members.find((m) => m.id === t.ownerId) : undefined;
                  const meta = t.type === 'oneTime'
                    ? (t.when.kind === 'none' ? `${room.name} · ${formatMin(t.estimateMin)}` : `${oneTimeLabel(t)} · ${formatMin(t.estimateMin)}`)
                    : `${room.name} · ${formatMin(t.estimateMin)}`;
                  const going = leaving.has(t.id);
                  return (
                    <div key={t.id} className={going ? 'celebrate leaving' : undefined} style={{ position: 'relative' }}>
                      {going && (
                        <span className="burst" aria-hidden="true" style={{ left: 22 }}>
                          {['#8FD3B2', '#F2CE6B', '#F2A097', '#B9A8E8', '#9CC9EE', '#EFA8C9', '#8FD3B2', '#F2CE6B'].map((c, i) => (
                            <i key={i} style={{ background: c, ['--a' as string]: `${i * 45}deg` }} />
                          ))}
                        </span>
                      )}
                      <TaskRow name={t.name} meta={meta} done={isDone(t)} onToggle={() => (going ? undefined : checkOff(t.id))} pad="4px 0 4px 0"
                        editTo={`/tasks/${t.id}`}
                        trailing={<>{owner && <Avatar member={owner} size={26} />}<RoomIcon room={room} /></>} />
                    </div>
                  );
                })}
                {sec.items.filter(visible).length === 0 && (
                  <div className="meta" style={{ padding: '10px 12px' }}>{sec.items.length === 0 ? 'Nothing here right now.' : 'All done for today. Nice work!'}</div>
                )}
                <Link to={sec.more} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44, padding: '0 10px', fontSize: 13, fontWeight: 800, color: sec.ink }}>
                  {sec.moreLabel}<Icon d={ICON.right} size={16} />
                </Link>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
