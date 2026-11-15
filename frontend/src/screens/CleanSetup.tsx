import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { newId, useStore } from '../store/store';
import type { ID } from '../domain/types';
import { buildPlan } from '../domain/session';
import { Decor, RoomIcon } from '../ui/components';
import { ICON, Icon, ROOM_TINTS, RoomsGridIcon } from '../ui/icons';

const TIMES = [15, 30, 45, 60, 90];

export function CleanSetup() {
  const { data, dispatch } = useStore();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const floors = [...data.floors].sort((a, b) => a.sortOrder - b.sortOrder);
  const [area, setArea] = useState<ID | 'all'>(params.get('floor') ?? floors[0]?.id ?? 'all');
  // Opened from a room's "Clean room" button: clean just that room.
  const singleRoom = data.rooms.find((r) => r.id === params.get('room'));
  const [mins, setMins] = useState(singleRoom ? 30 : 60);
  const [off, setOff] = useState<Record<ID, boolean>>({});
  const [menu, setMenu] = useState<'area' | 'rooms' | null>(null);

  const inArea = singleRoom ? [singleRoom] : data.rooms
    .filter((r) => area === 'all' || r.floorId === area)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const chosen = inArea.filter((r) => !off[r.id]);
  const plan = useMemo(() => buildPlan(data, chosen, mins), [data, chosen, mins]);
  const areaLabel = area === 'all' ? 'Whole home' : floors.find((f) => f.id === area)?.name ?? '';
  const roomLabel = chosen.length === inArea.length ? 'All rooms' : `${chosen.length} of ${inArea.length} rooms`;

  const start = () => {
    if (plan.taskCount === 0) return;
    dispatch({
      type: 'startSession',
      session: {
        id: newId('s'), floorId: singleRoom ? singleRoom.floorId : area, roomId: singleRoom?.id, minutes: mins,
        plan: [
          ...plan.rooms.map((p) => ({ roomId: p.room.id, taskIds: p.tasks.map((t) => t.id) })),
          ...plan.emptyRooms.map((r) => ({ roomId: r.id, taskIds: [] })),
        ],
        startedAt: new Date().toISOString(), pausedRemaining: null, extraMinutes: 0, doneTaskIds: [], startScore: 0,
      },
    });
    nav('/clean/session');
  };

  return (
    <div style={{ position: 'relative', minHeight: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      onClick={() => menu && setMenu(null)}>
      <Decor size={200} color="var(--mint-tint)" style={{ top: -100, left: -60 }} />
      <Decor size={70} color="var(--cream)" style={{ top: 30, right: 30 }} />

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', padding: '8px 10px' }}>
        <button className="icon-btn" aria-label="Close" onClick={() => nav(-1)}><Icon d={ICON.close} /></button>
      </div>

      <div style={{ position: 'relative', padding: '0 20px 16px', display: 'flex', flexDirection: 'column', gap: 18, flex: 1 }}>
        <h1 className="title">Let's tidy up</h1>

        {singleRoom ? (
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px' }}>
            <RoomIcon room={singleRoom} size={40} iconSize={22} />
            <div>
              <div className="h" style={{ fontSize: 18 }}>{singleRoom.name}</div>
              <div className="meta">{floors.find((f) => f.id === singleRoom.floorId)?.name}</div>
            </div>
          </div>
        ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, position: 'relative', zIndex: 4 }}
          onClick={(e) => e.stopPropagation()}>
          <div style={{ position: 'relative' }}>
            <button className="dd" onClick={() => setMenu(menu === 'area' ? null : 'area')} aria-haspopup="listbox" aria-expanded={menu === 'area'} aria-label={`Floor: ${areaLabel}`}>
              <Icon d={ICON.home} size={18} style={{ color: 'var(--muted)' }} />
              <span style={{ flex: 1 }}>{areaLabel}</span>
              <Icon d={ICON.down} size={18} className={'chev' + (menu === 'area' ? ' up' : '')} style={{ color: 'var(--muted)' }} />
            </button>
            {menu === 'area' && (
              <div className="menu" role="listbox" aria-label="Floor">
                {[...floors.map((f) => ({ id: f.id as ID | 'all', name: f.name })), { id: 'all' as const, name: 'Whole home' }].map((o) => (
                  <button key={o.id} className="mi" role="option" aria-selected={area === o.id}
                    style={area === o.id ? { background: 'var(--mint-tint)' } : undefined}
                    onClick={() => { setArea(o.id); setOff({}); setMenu(null); }}>
                    <span style={{ flex: 1 }}>{o.name}</span>
                    {area === o.id && <Icon d={ICON.check} size={18} strokeWidth={2.5} style={{ color: 'var(--mint-ink)' }} />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ position: 'relative' }}>
            <button className="dd" onClick={() => setMenu(menu === 'rooms' ? null : 'rooms')} aria-haspopup="true" aria-expanded={menu === 'rooms'} aria-label={`Select rooms: ${roomLabel}`}>
              <RoomsGridIcon size={18} style={{ color: 'var(--muted)' }} />
              <span style={{ flex: 1 }}>Select rooms</span>
              <Icon d={ICON.down} size={18} className={'chev' + (menu === 'rooms' ? ' up' : '')} style={{ color: 'var(--muted)' }} />
            </button>
            {menu === 'rooms' && (
              <div className="menu" role="group" aria-label="Rooms to include" style={{ left: 'auto', width: 240 }}>
                {inArea.map((r) => {
                  const inc = !off[r.id];
                  return (
                    <button key={r.id} className="mi" role="menuitemcheckbox" aria-checked={inc} onClick={() => setOff({ ...off, [r.id]: inc })}>
                      <span className={'box' + (inc ? ' on' : '')}><Icon d={ICON.check} size={14} strokeWidth={3} style={{ opacity: inc ? 1 : 0 }} /></span>
                      <span className="dot" style={{ background: ROOM_TINTS[r.tint].dot }} />
                      <span style={{ flex: 1 }}>{r.name}</span>
                    </button>
                  );
                })}
                <button className="btn" style={{ marginTop: 4, minHeight: 44, borderRadius: 12, fontSize: 14 }} onClick={() => setMenu(null)}>Done</button>
              </div>
            )}
          </div>
        </div>
        )}

        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 className="lbl">How long</h2>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }} role="group" aria-label="Time available">
            {TIMES.map((m) => <button key={m} className="opt" style={{ fontSize: 14 }} aria-pressed={mins === m} onClick={() => setMins(m)}>{m}m</button>)}
          </div>
        </section>

        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2 className="lbl">Your list</h2>
            <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 700 }}>{plan.taskCount} {plan.taskCount === 1 ? 'task' : 'tasks'} · {plan.rooms.length} {plan.rooms.length === 1 ? 'room' : 'rooms'}</span>
          </div>
          <div className="h" style={{ fontSize: 26 }}>{plan.plannedMinutes} of {mins} min</div>
          <div style={{ height: 10, borderRadius: 5, background: 'var(--track)', overflow: 'hidden', display: 'flex' }}>
            {plan.rooms.map((p) => (
              <span key={p.room.id} style={{ height: '100%', width: `${(p.minutes / mins) * 100}%`, background: ROOM_TINTS[p.room.tint].dot, borderRight: '2px solid #fff' }} />
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {plan.rooms.map((p, i) => (
              <div key={p.room.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                <span className="dot" style={{ background: ROOM_TINTS[p.room.tint].dot }} />
                <span style={{ flex: 1, fontWeight: 800 }}>{i + 1}. {p.room.name}</span>
                <span style={{ color: 'var(--muted)' }}>{p.tasks.length} {p.tasks.length === 1 ? 'task' : 'tasks'} · {p.minutes} min</span>
              </div>
            ))}
            {plan.emptyRooms.map((r) => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: 'var(--faint)' }}>
                <span className="dot" style={{ background: '#DCD8E4' }} />
                <span style={{ flex: 1, fontWeight: 800 }}>{r.name}</span>
                <span>None</span>
              </div>
            ))}
            {chosen.length === 0 && <div className="meta">Pick at least one room.</div>}
            {singleRoom && plan.taskCount === 0 && <div className="meta">Everything here was done recently. Nothing needs doing right now.</div>}
          </div>
        </section>
      </div>

      <div style={{ position: 'relative', padding: '0 20px 24px' }}>
        <button className="btn lg" onClick={start} disabled={plan.taskCount === 0} style={plan.taskCount === 0 ? { opacity: 0.4 } : undefined}>
          <Icon d={ICON.sparkleOne} />Start cleaning
        </button>
      </div>
    </div>
  );
}
