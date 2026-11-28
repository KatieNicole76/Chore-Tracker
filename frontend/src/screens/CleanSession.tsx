import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { newId, useStore } from '../store/store';
import type { CleaningSession } from '../domain/types';
import { formatMin } from '../domain/schedule';
import { RoomIcon } from '../ui/components';
import { TaskRow } from '../ui/TaskRow';
import { ICON, Icon } from '../ui/icons';

/** 45:00 under an hour, 1:30:00 from an hour up. */
export function formatClock(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const ss = String(sec % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function remainingSeconds(s: CleaningSession, now = Date.now()) {
  if (s.pausedRemaining !== null) return s.pausedRemaining;
  const total = (s.minutes + s.extraMinutes) * 60;
  return Math.max(0, Math.round(total - (now - new Date(s.startedAt).getTime()) / 1000));
}

/** "Kitchen" for a one-room clean, otherwise the floor name or "Whole home". */
export function sessionAreaLabel(s: Pick<CleaningSession, 'floorId' | 'roomId'>, data: { floors: { id: string; name: string }[]; rooms: { id: string; name: string }[] }) {
  if (s.roomId) return data.rooms.find((r) => r.id === s.roomId)?.name ?? 'This room';
  return s.floorId === 'all' ? 'Whole home' : data.floors.find((f) => f.id === s.floorId)?.name ?? 'Home';
}

export function CleanSession() {
  const { data, dispatch } = useStore();
  const nav = useNavigate();
  const s = data.session;
  const [, tick] = useState(0);
  const [opened, setOpened] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const allIds = s ? s.plan.flatMap((p) => p.taskIds) : [];
  const allDone = !!s && allIds.length > 0 && allIds.every((id) => s.doneTaskIds.includes(id));
  useEffect(() => { if (allDone) nav('/clean/done', { replace: true }); }, [allDone, nav]);

  if (!s) return <Navigate to="/clean" replace />;

  const task = (id: string) => data.tasks.find((t) => t.id === id);
  const left = remainingSeconds(s);
  const paused = s.pausedRemaining !== null;
  const doneMin = s.doneTaskIds.reduce((n, id) => n + (task(id)?.estimateMin ?? 0), 0);
  const total = s.minutes + s.extraMinutes;

  const togglePause = () => {
    if (paused) {
      const elapsed = total * 60 - s.pausedRemaining!;
      dispatch({ type: 'sessionUpdate', patch: { pausedRemaining: null, startedAt: new Date(Date.now() - elapsed * 1000).toISOString() } });
    } else {
      dispatch({ type: 'sessionUpdate', patch: { pausedRemaining: left } });
    }
  };
  const addTen = () => dispatch({
    type: 'sessionUpdate',
    patch: { extraMinutes: s.extraMinutes + 10, pausedRemaining: paused ? s.pausedRemaining! + 600 : null },
  });

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={{ position: 'relative', overflow: 'hidden', background: 'var(--mint-tint)', padding: '10px 20px 20px', borderRadius: '0 0 32px 32px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span aria-hidden="true" style={{ position: 'absolute', width: 150, height: 150, borderRadius: '50%', background: '#BFE6D3', top: -50, right: -40 }} />
        <span aria-hidden="true" style={{ position: 'absolute', width: 10, height: 10, borderRadius: '50%', background: '#fff', top: 92, right: 120 }} />
        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button className="icon-btn" style={{ marginLeft: -12 }} aria-label="Home" onClick={() => nav('/')}><Icon d={ICON.back} /></button>
          <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--mint-ink)' }}>{sessionAreaLabel(s, data)} · {formatMin(s.minutes)}</span>
          <button aria-label="Add 10 minutes" onClick={addTen}
            style={{ minHeight: 36, padding: '0 12px', borderRadius: 999, border: 0, background: '#fff', font: '800 13px var(--font-body)' }}>+10 min</button>
        </div>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span className="h" style={{ fontSize: 48, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
              {formatClock(left)}
            </span>
            <span style={{ fontSize: 15, color: 'var(--mint-ink)', fontWeight: 700 }}>{left === 0 ? "time's up" : paused ? 'paused' : ''}</span>
          </div>
          <button aria-label={paused ? 'Resume timer' : 'Pause timer'} onClick={togglePause}
            style={{ width: 62, height: 62, borderRadius: '50%', border: 0, background: 'var(--ink)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon d={paused ? ICON.play : ICON.pause} size={26} />
          </button>
        </div>
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800, color: 'var(--mint-ink)' }}>
            <span>{s.doneTaskIds.length} of {allIds.length} tasks</span>
          </div>
          <div style={{ height: 10, borderRadius: 5, background: '#fff', overflow: 'hidden' }}>
            <span style={{ display: 'block', height: '100%', width: `${Math.min(100, (doneMin / total) * 100)}%`, background: 'var(--clean-progress)', borderRadius: 5, transition: 'width .3s' }} />
          </div>
        </div>
      </header>

      <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
        {s.plan.map((p) => {
          const room = data.rooms.find((r) => r.id === p.roomId);
          if (!room) return null;
          const empty = p.taskIds.length === 0;
          const finished = !empty && p.taskIds.every((id) => s.doneTaskIds.includes(id));
          const mins = p.taskIds.reduce((n, id) => n + (task(id)?.estimateMin ?? 0), 0);
          const isOpen = !empty && (opened[p.roomId] ?? !finished);
          return (
            <section key={p.roomId} style={{ background: '#fff', borderRadius: 22, overflow: 'hidden', border: '1.5px solid var(--line)' }}>
              <button onClick={() => !empty && setOpened({ ...opened, [p.roomId]: !isOpen })} aria-expanded={isOpen}
                style={{ width: '100%', border: 0, background: 'none', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10, minHeight: 54, padding: '0 12px 0 14px', cursor: empty ? 'default' : 'pointer' }}>
                <RoomIcon room={room} size={30} iconSize={17} radius={10} />
                <span className="h" style={{ fontSize: 18, flex: 1 }}>{room.name}</span>
                <span className="chip" style={empty || finished ? { background: 'var(--mint-tint)', color: 'var(--mint-ink)' } : { background: 'var(--gray-tint)', color: 'var(--gray-ink)' }}>
                  {empty || finished ? 'All clean' : `${mins} min`}
                </span>
                {!empty && <Icon d={ICON.down} size={20} className={'chev' + (isOpen ? ' up' : '')} style={{ color: 'var(--muted)' }} />}
              </button>
              {isOpen && <>
                {p.taskIds.map((id) => {
                  const t = task(id);
                  if (!t) return null;
                  const d = s.doneTaskIds.includes(id);
                  return (
                    <TaskRow key={id} name={t.name} done={d} pad="0 10px 0 6px"
                      trailing={<span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 700 }}>{t.estimateMin} min</span>}
                      onToggle={() => {
                        const next = d ? s.doneTaskIds.filter((x) => x !== id) : [...s.doneTaskIds, id];
                        if (p.taskIds.every((x) => next.includes(x))) setOpened((o) => { const c = { ...o }; delete c[p.roomId]; return c; });
                        // Unticking removes this session's check-off only, not other check-offs from today.
                        const undoId = d ? data.completions.find((c) => c.taskId === id && c.sessionId === s.id)?.id : undefined;
                        if (d && !undoId) return;
                        dispatch({ type: 'sessionToggle', taskId: id, completionId: newId('c'), undoId });
                      }} />
                  );
                })}
                <div style={{ height: 6 }} />
              </>}
            </section>
          );
        })}
      </div>

      <div style={{ padding: '0 20px 24px' }}>
        <button className="btn outline lg" style={{ minHeight: 54, fontSize: 15 }} onClick={() => {
          // Show what got done; with nothing checked off there's nothing to celebrate, so just go home.
          if (s.doneTaskIds.length > 0) nav('/clean/done', { state: { stopped: true } });
          else { dispatch({ type: 'endSession' }); nav('/'); }
        }}>Stop for now</button>
      </div>
    </div>
  );
}
