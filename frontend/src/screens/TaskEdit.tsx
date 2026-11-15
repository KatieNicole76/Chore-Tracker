import { useState, type CSSProperties } from 'react';
import { NotFound } from '../ui/NotFound';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { newId, useStore } from '../store/store';
import type { Frequency, FrequencyUnit, ID, OneTimeWhen, Priority, Task, TaskType } from '../domain/types';
import { isoDate, lastCompletion, lastDoneLong } from '../domain/schedule';
import { FormHeader, OptionGrid, RoomIcon } from '../ui/components';
import { ICON, Icon, MEMBER_COLORS } from '../ui/icons';
import { DoneDateSheet } from '../ui/DoneDateSheet';

type FreqKind = Frequency['kind'];

const TYPE_ON: Record<TaskType, CSSProperties> = {
  upkeep: { background: 'var(--mint-tint)', borderColor: 'var(--clean)' },
  maintenance: { background: 'var(--lilac-tint)', borderColor: 'var(--organized)' },
  oneTime: { background: 'var(--butter-tint)', borderColor: 'var(--due)' },
};
const TIME_OPTS: Record<'short' | 'long', [number, string][]> = {
  short: [[5, '5m'], [10, '10m'], [15, '15m'], [30, '30m'], [45, '45m']],
  long: [[15, '15m'], [30, '30m'], [60, '1 h'], [120, '2 h']],
};

/** Edit an existing task (or a new one); a link to a deleted task shows "not found" instead of a blank form. */
export function TaskEdit() {
  const { taskId } = useParams();
  const { data } = useStore();
  const archived = data.tasks.find((t) => t.id === taskId)?.archived;
  if (taskId && (!data.tasks.some((x) => x.id === taskId) || archived)) {
    return <NotFound what="Task" backTo={'/'} backLabel="Back to today" />;
  }
  return <TaskForm />;
}

function TaskForm() {
  const { taskId } = useParams();
  const [params] = useSearchParams();
  const { data, dispatch } = useStore();
  const nav = useNavigate();
  const existing = data.tasks.find((t) => t.id === taskId);

  const [type, setType] = useState<TaskType>(existing?.type ?? (params.get('type') as TaskType) ?? 'upkeep');
  const [name, setName] = useState(existing?.name ?? '');
  const [roomId, setRoomId] = useState<ID>(existing?.roomId ?? params.get('room') ?? data.rooms[0]?.id);
  const [roomMenu, setRoomMenu] = useState(false);
  const [min, setMin] = useState(existing?.estimateMin ?? 15);
  const [customMin, setCustomMin] = useState(false);
  const startMin = existing?.estimateMin ?? 15;
  const [customUnit, setCustomUnit] = useState<'min' | 'hr'>(startMin >= 60 && startMin % 30 === 0 ? 'hr' : 'min');
  const [customDraft, setCustomDraft] = useState(String(customUnit === 'hr' ? startMin / 60 : startMin));
  const initFreq: Frequency = existing && existing.type !== 'oneTime' ? existing.frequency : { kind: 'every', n: 3, unit: type === 'maintenance' ? 'months' : 'days' };
  const [freqKind, setFreqKind] = useState<FreqKind>(initFreq.kind);
  const [every, setEvery] = useState(initFreq.kind === 'every' ? initFreq.n : 3);
  const [unit, setUnit] = useState<FrequencyUnit>(initFreq.kind === 'every' ? initFreq.unit : 'days');
  // One-time tasks: the due date is optional (most have none).
  const initWhen: OneTimeWhen = existing?.type === 'oneTime' ? existing.when : { kind: 'none' };
  const initDate = initWhen.kind === 'date' || initWhen.kind === 'today' ? initWhen.date
    : initWhen.kind === 'week' ? isoDate(new Date(new Date(initWhen.weekOf + 'T12:00:00').getTime() + 6 * 864e5)) : '';
  const [hasDate, setHasDate] = useState(!!initDate);
  const [date, setDate] = useState(initDate || isoDate(new Date(Date.now() + 7 * 864e5)));
  const [priority, setPriority] = useState<Priority>(existing?.type === 'oneTime' ? existing.priority : 'medium');
  const [owner, setOwner] = useState<ID | null>(existing && existing.type !== 'upkeep' ? existing.ownerId : null);
  const last = existing ? lastCompletion(existing.id, data.completions) : undefined;
  const lastBy = last ? data.members.find((m) => m.id === last.memberId) : undefined;
  const [changingDate, setChangingDate] = useState(false);

  const room = data.rooms.find((r) => r.id === roomId);
  const floor = data.floors.find((f) => f.id === room?.floorId);
  const timeOpts = TIME_OPTS[type === 'upkeep' ? 'short' : 'long'];
  const isCustom = customMin || !timeOpts.some(([m]) => m === min);

  const pickType = (t: TaskType) => {
    setType(t);
    if (!existing) {
      setMin(t === 'upkeep' ? 15 : t === 'maintenance' ? 30 : 15);
      setCustomMin(false);
      if (t !== 'oneTime') { setFreqKind('every'); setEvery(3); setUnit(t === 'maintenance' ? 'months' : 'days'); }
    }
  };

  const back = () => (window.history.length > 1 ? nav(-1) : nav(room ? `/rooms/${room.id}` : '/rooms'));

  const save = () => {
    if (!name.trim() || !room) return;
    const base = { id: existing?.id ?? newId('t'), householdId: data.household.id, roomId: room.id, name: name.trim(), estimateMin: min, createdAt: existing?.createdAt ?? new Date().toISOString() };
    const frequency: Frequency = freqKind === 'every' ? { kind: 'every', n: every, unit }
      : { kind: freqKind };
    const when: OneTimeWhen = hasDate && date ? { kind: 'date', date } : { kind: 'none' };
    const task: Task = type === 'upkeep' ? { ...base, type, frequency }
      : type === 'maintenance' ? { ...base, type, frequency, ownerId: owner }
      : { ...base, type, priority, when, ownerId: owner };
    dispatch({ type: 'saveTask', task });
    back();
  };

  const ring = '0 0 0 3px #fff, 0 0 0 5px var(--ink)';

  return (
    <div style={{ background: '#fff', minHeight: '100%' }}>
      <FormHeader title={existing ? 'Edit task' : 'New task'} onCancel={back} onSave={save} canSave={!!name.trim() && !!room} />
      <div className="form-body" style={{ gap: 16 }}>
        <div className="field-group">
          <span className="lbl">Type</span>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }} role="group" aria-label="Task type">
            {([['upkeep', 'Upkeep'], ['maintenance', 'Maintenance'], ['oneTime', 'One-time']] as [TaskType, string][]).map(([id, label]) => (
              <button key={id} aria-pressed={type === id} onClick={() => pickType(id)}
                style={{ minHeight: 48, borderRadius: 16, borderWidth: 1.5, borderStyle: 'solid', borderColor: 'var(--line-strong)', background: '#fff', padding: '0 8px', font: '800 15px var(--font-body)', ...(type === id ? TYPE_ON[id] : {}) }}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <label className="lbl" htmlFor="taskname">Task</label>
          <input id="taskname" className="field" style={{ fontWeight: 600, fontSize: 15 }} value={name} onChange={(e) => setName(e.target.value)}
            placeholder={type === 'upkeep' ? 'e.g. Clean shower glass' : type === 'maintenance' ? 'e.g. Change the air filter' : 'e.g. Fix squeaky door'} />
        </div>

        <div className="field-group" style={{ position: 'relative' }}>
          <span className="lbl">Room</span>
          <button className="field" aria-label={`Room: ${room?.name ?? 'none'}`} aria-expanded={roomMenu} onClick={() => setRoomMenu(!roomMenu)}
            style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', padding: '0 12px 0 8px', minHeight: 52, fontSize: 15, fontWeight: 600 }}>
            {room && <RoomIcon room={room} size={34} iconSize={18} radius={11} />}
            <span style={{ flex: 1 }}>{room?.name ?? 'Pick a room'}</span>
            <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 700 }}>{floor?.name}</span>
            <Icon d={roomMenu ? ICON.down : ICON.right} size={18} style={{ color: 'var(--muted)' }} />
          </button>
          {roomMenu && (
            <div className="menu" role="listbox" aria-label="Room" style={{ top: 86, maxHeight: 320, overflowY: 'auto' }}>
              {data.rooms.map((r) => (
                <button key={r.id} className="mi" role="option" aria-selected={r.id === roomId}
                  style={r.id === roomId ? { background: 'var(--mint-tint)' } : undefined}
                  onClick={() => { setRoomId(r.id); setRoomMenu(false); }}>
                  <RoomIcon room={r} size={28} iconSize={16} radius={9} />
                  <span style={{ flex: 1 }}>{r.name}</span>
                  <span className="meta">{data.floors.find((f) => f.id === r.floorId)?.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="field-group">
          <span className="lbl">Takes about</span>
          <div className="grid" style={{ gridTemplateColumns: `repeat(${timeOpts.length + 1}, minmax(0, 1fr))` }} role="group" aria-label="Estimated time">
            {timeOpts.map(([m, label]) => (
              <button key={m} className="opt" aria-pressed={!isCustom && min === m} onClick={() => { setMin(m); setCustomMin(false); }}>{label}</button>
            ))}
            <button className="opt" aria-pressed={isCustom} style={isCustom ? undefined : { color: '#3F7A63' }} onClick={() => { setCustomMin(true); setCustomDraft(String(customUnit === 'hr' ? +(min / 60).toFixed(2) : min)); }}>Other</button>
          </div>
          {isCustom && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input className="field" type="number" inputMode="decimal" min={customUnit === 'hr' ? 0.25 : 1} step={customUnit === 'hr' ? 0.25 : 1}
                aria-label={customUnit === 'hr' ? 'Hours' : 'Minutes'} value={customDraft} style={{ width: 110 }}
                onChange={(e) => {
                  setCustomDraft(e.target.value);
                  const v = Number(e.target.value);
                  if (v > 0) setMin(Math.max(1, Math.min(24 * 60, Math.round(customUnit === 'hr' ? v * 60 : v))));
                }} />
              <div className="segs" role="group" aria-label="Unit" style={{ flex: 1 }}>
                {(['min', 'hr'] as const).map((u) => (
                  <button key={u} className="seg" aria-selected={customUnit === u} aria-pressed={customUnit === u}
                    onClick={() => {
                      setCustomUnit(u);
                      setCustomDraft(String(u === 'hr' ? +(min / 60).toFixed(2) : min));
                    }}>{u === 'min' ? 'Minutes' : 'Hours'}</button>
                ))}
              </div>
            </div>
          )}
        </div>

        {type !== 'oneTime' ? (
          <div className="field-group" style={{ gap: 10 }}>
            <span className="lbl">How often</span>
            <OptionGrid label="How often" columns={3} value={freqKind} onChange={setFreqKind}
              options={[{ id: 'daily', label: 'Daily' }, { id: 'weekly', label: 'Weekly' }, { id: 'monthly', label: 'Monthly' }, { id: 'every', label: 'Every X' }, { id: 'asNeeded', label: 'As needed' }]} />
            {freqKind === 'asNeeded' && (
              <div className="meta" style={{ padding: '0 4px' }}>Never shows as due and doesn't affect the Clean score. Tick it off whenever you do it.</div>
            )}
            {freqKind === 'every' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderRadius: 18, background: 'var(--ground)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, flex: 1 }}>Every {every} {every === 1 ? unit.slice(0, -1) : unit}</span>
                  <button className="step" aria-label="Fewer" onClick={() => setEvery(Math.max(1, every - 1))}>−</button>
                  <span className="h" style={{ fontSize: 22, minWidth: 28, textAlign: 'center' }}>{every}</span>
                  <button className="step" aria-label="More" onClick={() => setEvery(Math.min(30, every + 1))}>+</button>
                </div>
                <OptionGrid label="Repeat unit" columns={3} value={unit} onChange={setUnit}
                  options={[{ id: 'days', label: 'Days' }, { id: 'weeks', label: 'Weeks' }, { id: 'months', label: 'Months' }]} />
              </div>
            )}
          </div>
        ) : (
          <div className="field-group" style={{ gap: 10 }}>
            <span className="lbl">Due date <span style={{ fontWeight: 700, letterSpacing: 0, textTransform: 'none', color: 'var(--muted)' }}>· optional</span></span>
            {hasDate ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input className="field" type="date" aria-label="Due date" value={date} min={isoDate(new Date())} onChange={(e) => setDate(e.target.value)} style={{ flex: 1 }} />
                <button className="btn outline" style={{ minHeight: 50, borderRadius: 14, fontSize: 14 }} onClick={() => setHasDate(false)}>No date</button>
              </div>
            ) : (
              <button className="field" onClick={() => setHasDate(true)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', color: 'var(--muted)', fontWeight: 700, borderStyle: 'dashed', background: '#fff' }}>
                <Icon d={ICON.plus} size={18} />Add a due date
              </button>
            )}
          </div>
        )}

        {type === 'oneTime' && (
          <div className="field-group">
            <span className="lbl">Priority</span>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }} role="group" aria-label="Priority">
              {([['low', 'Low', 'var(--clean)', 'var(--mint-tint)'], ['medium', 'Medium', 'var(--due)', 'var(--butter-tint)'], ['high', 'High', 'var(--care)', 'var(--blush-tint)']] as [Priority, string, string, string][]).map(([id, label, dot, bg]) => (
                <button key={id} className="opt" aria-pressed={priority === id} onClick={() => setPriority(id)}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 14, ...(priority === id ? { background: bg, borderColor: dot, color: 'var(--ink)' } : {}) }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: dot }} />{label}
                </button>
              ))}
            </div>
          </div>
        )}

        {type !== 'upkeep' && (
          <div className="field-group">
            <span className="lbl">Who</span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Owner">
              {[null, ...data.members].map((m) => {
                const on = (m?.id ?? null) === owner;
                const c = m ? MEMBER_COLORS[m.color] : null;
                return (
                  <button key={m?.id ?? 'anyone'} aria-pressed={on} onClick={() => setOwner(m?.id ?? null)}
                    style={{ border: 0, background: 'none', padding: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, font: '700 12px var(--font-body)', minWidth: 52 }}>
                    <span className="av" style={{ width: 44, height: 44, fontSize: 15, boxShadow: on ? ring : undefined, ...(c ? { background: c.bg, color: c.fg } : { background: '#fff', color: 'var(--muted)', border: '1.5px dashed var(--ring)' }) }}>
                      {m?.initial ?? '+'}
                    </span>
                    {m?.name ?? 'Anyone'}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {existing && (
          <div className="field-group">
            <span className="lbl">Last done</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 50, padding: '0 6px 0 14px', borderRadius: 14, background: 'var(--ground)' }}>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>
                {last ? lastDoneLong(last.completedAt) : 'Not done yet'}
                {lastBy && <span className="meta" style={{ fontWeight: 600 }}> · {lastBy.name}</span>}
              </span>
              {last && <button className="btn outline" style={{ minHeight: 40, fontSize: 13, padding: '0 14px' }} onClick={() => setChangingDate(true)}>Change</button>}
            </div>
          </div>
        )}
        {changingDate && last && existing && <DoneDateSheet completion={last} taskName={existing.name} onClose={() => setChangingDate(false)} />}

        {existing && (
          <button className="btn outline" style={{ color: 'var(--blush-ink)' }}
            onClick={() => { dispatch({ type: 'deleteTask', taskId: existing.id }); back(); }}>Delete task</button>
        )}
      </div>
    </div>
  );
}
