import { useState } from 'react';
import { NotFound } from '../ui/NotFound';
import { useNavigate, useParams } from 'react-router-dom';
import { newId, useStore } from '../store/store';
import type { RoomTint, Task } from '../domain/types';
import { suggestionsFor } from '../domain/suggestions';
import { formatMin, frequencyLabel } from '../domain/schedule';
import { FormHeader, ProgressBar, RoomGlyph } from '../ui/components';
import { ICON, Icon, ROOM_TINTS } from '../ui/icons';
import { ROOM_ICON_FILES, resolveRoomIcon } from '../ui/roomIcons';

const fl = { minHeight: 44, padding: '0 16px', borderRadius: 999, border: '1.5px solid var(--line-strong)', background: '#fff', font: '800 14px var(--font-body)', display: 'inline-flex', alignItems: 'center', gap: 6 } as const;

/** Edit an existing room (or a new one); a link to a deleted room shows "not found" instead of a blank form. */
export function RoomEdit() {
  const { roomId } = useParams();
  const { data } = useStore();
  const archived = false;
  if (roomId && (!data.rooms.some((x) => x.id === roomId) || archived)) {
    return <NotFound what="Room" backTo={'/rooms'} backLabel="Back to rooms" />;
  }
  return <RoomForm />;
}

function RoomForm() {
  const { roomId } = useParams();
  const { data, dispatch } = useStore();
  const nav = useNavigate();
  const existing = data.rooms.find((r) => r.id === roomId);

  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState<string>(existing ? resolveRoomIcon(existing.icon) : ROOM_ICON_FILES[0]?.key ?? 'door');
  const [tint, setTint] = useState<RoomTint>(existing?.tint ?? 'sky');
  const [floorId, setFloorId] = useState(existing?.floorId ?? data.floors[0]?.id);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  // Suggested chores for new rooms, based on the icon. Unticked ones are remembered per icon.
  const [suggest, setSuggest] = useState(!existing);
  const [skipped, setSkipped] = useState<Record<string, boolean>>({});
  const suggestions = suggestionsFor(icon);
  const chosen = suggestions.filter((t) => !skipped[`${icon}:${t.name}`]);

  const floor = data.floors.find((f) => f.id === floorId);
  // Go back to exactly where you came from (keeps the room's open tab).
  const back = () => (window.history.length > 1 ? nav(-1) : nav(existing ? `/rooms/${existing.id}` : '/rooms'));

  const addFloor = () => {
    const n = draft.trim();
    if (!n) return;
    const found = data.floors.find((f) => f.name.toLowerCase() === n.toLowerCase());
    if (found) { setFloorId(found.id); } else {
      const id = newId('f');
      dispatch({ type: 'addFloor', floor: { id, householdId: data.household.id, name: n, sortOrder: data.floors.length } });
      setFloorId(id);
    }
    setAdding(false);
    setDraft('');
  };

  const save = () => {
    if (!name.trim() || !floorId) return;
    const id = existing?.id ?? newId('r');
    dispatch({ type: 'saveRoom', room: { id, householdId: data.household.id, name: name.trim(), icon, tint, floorId, sortOrder: existing?.sortOrder ?? data.rooms.length } });
    if (!existing && suggest) {
      const createdAt = new Date().toISOString();
      for (const t of chosen) {
        const base = { id: newId('t'), householdId: data.household.id, roomId: id, name: t.name, estimateMin: t.minutes, createdAt };
        const task: Task = t.type === 'upkeep'
          ? { ...base, type: 'upkeep', frequency: t.frequency }
          : { ...base, type: 'maintenance', frequency: t.frequency, ownerId: null };
        dispatch({ type: 'saveTask', task });
      }
    }
    if (existing) back();
    else nav(`/rooms/${id}`, { replace: true });
  };

  return (
    <div style={{ background: '#fff', minHeight: '100%' }}>
      <FormHeader title={existing ? 'Edit room' : 'New room'} onCancel={back} onSave={save} canSave={!!name.trim() && !!floorId} />
      <div className="form-body">
        <div style={{ display: 'flex', justifyContent: 'center', padding: '14px 0 4px', background: 'var(--ground)', borderRadius: 24 }}>
          <div style={{ width: 170, background: '#fff', border: '1.5px solid var(--line)', borderRadius: 22, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 800, minWidth: 0 }}>
              <span className="ri" style={{ width: 30, height: 30, borderRadius: 10, background: ROOM_TINTS[tint].fill }}><RoomGlyph icon={icon} size={17} /></span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name || 'New room'}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
              <span style={{ color: 'var(--mint-ink)' }}>Clean</span><span>100%</span>
            </div>
            <ProgressBar pct={100} color="var(--clean)" height={7} />
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>{floor?.name}</div>
          </div>
        </div>

        <div className="field-group">
          <label className="lbl" htmlFor="roomname">Name</label>
          <input id="roomname" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Office" />
        </div>

        <div className="field-group" style={{ gap: 10 }}>
          <h2 className="lbl">Icon</h2>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8 }} role="group" aria-label="Icon">
            {ROOM_ICON_FILES.map(({ key: id, label }) => (
              <button key={id} aria-pressed={icon === id} aria-label={label} title={label}
                onClick={() => setIcon(id)}
                style={{ aspectRatio: '1', borderRadius: 16, border: `2px solid ${icon === id ? 'var(--ink)' : 'transparent'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, background: icon === id ? ROOM_TINTS[tint].fill : 'var(--ground)' }}>
                <RoomGlyph icon={id} size={24} />
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }} role="group" aria-label="Color">
            {(Object.keys(ROOM_TINTS) as RoomTint[]).map((id) => (
              <button key={id} aria-pressed={tint === id} aria-label={ROOM_TINTS[id].label} onClick={() => setTint(id)}
                style={{ width: 36, height: 36, borderRadius: '50%', border: 0, padding: 0, background: ROOM_TINTS[id].fill, boxShadow: tint === id ? '0 0 0 3px #fff, 0 0 0 5px var(--ink)' : undefined }} />
            ))}
          </div>
        </div>

        <div className="field-group" style={{ gap: 10 }}>
          <h2 className="lbl">Floor</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="group" aria-label="Floor">
            {data.floors.map((f) => (
              <button key={f.id} aria-pressed={floorId === f.id} onClick={() => setFloorId(f.id)}
                style={{ ...fl, ...(floorId === f.id ? { background: 'var(--ink)', borderColor: 'var(--ink)', color: '#fff' } : {}) }}>{f.name}</button>
            ))}
            {!adding && (
              <button style={{ ...fl, borderStyle: 'dashed', color: 'var(--lilac-ink)' }} onClick={() => { setAdding(true); setDraft(''); }}>
                <Icon d={ICON.plus} size={16} />New floor
              </button>
            )}
          </div>
          {adding && (
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="field" autoFocus aria-label="New floor name" value={draft} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addFloor()} placeholder="e.g. Basement" style={{ flex: 1 }} />
              <button className="btn" style={{ minHeight: 50, borderRadius: 14 }} onClick={addFloor}>Add</button>
            </div>
          )}
        </div>

        {!existing && (
          <div className="field-group" style={{ gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 48, cursor: 'pointer' }}>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 800 }}>Include suggested tasks</span>
              <input type="checkbox" role="switch" className="switch" checked={suggest} onChange={(e) => setSuggest(e.target.checked)} aria-label="Include suggested tasks" />
            </label>
            {suggest && (
              <div className="card" style={{ padding: '4px 0' }}>
                {(['upkeep', 'maintenance'] as const).map((type) => {
                  const list = suggestions.filter((t) => t.type === type);
                  if (!list.length) return null;
                  return (
                    <div key={type}>
                      <div className="lbl" style={{ padding: '10px 14px 2px' }}>{type === 'upkeep' ? 'Upkeep' : 'Maintenance'}</div>
                      {list.map((t) => {
                        const k = `${icon}:${t.name}`;
                        const on = !skipped[k];
                        return (
                          <button key={k} className="mi" role="menuitemcheckbox" aria-checked={on} onClick={() => setSkipped({ ...skipped, [k]: on })}
                            style={{ width: '100%', minWidth: 0, padding: '6px 14px', minHeight: 48, borderRadius: 0 }}>
                            <span className={'box' + (on ? ' on' : '')}><Icon d={ICON.check} size={14} strokeWidth={3} style={{ opacity: on ? 1 : 0 }} /></span>
                            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                              <span style={{ color: on ? 'var(--ink)' : 'var(--faint)', textDecoration: on ? undefined : 'line-through' }}>{t.name}</span>
                              <span className="meta" style={{ fontWeight: 600 }}>{formatMin(t.minutes)} · {frequencyLabel(t.frequency)}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
                <div className="meta" style={{ padding: '6px 14px 10px' }}>{chosen.length} of {suggestions.length} will be added. You can edit them later.</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
