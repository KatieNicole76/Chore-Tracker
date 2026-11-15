import { useEffect, useState } from 'react';
import type { Completion } from '../domain/types';
import { isoDate } from '../domain/schedule';
import { useStore } from '../store/store';

/**
 * Bottom sheet for changing the day a task was done ("I actually did it
 * yesterday"). Keeps the time of day when moving to another day.
 */
export function DoneDateSheet({ completion, taskName, onClose }: { completion: Completion; taskName: string; onClose: () => void }) {
  const { dispatch } = useStore();
  const original = new Date(completion.completedAt);
  const [day, setDay] = useState(isoDate(original));
  const today = isoDate(new Date());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = () => {
    if (!day || day > today) return;
    const [y, m, d] = day.split('-').map(Number);
    const when = new Date(original);
    when.setFullYear(y, m - 1, d);
    if (when > new Date()) when.setTime(Date.now() - 60_000); // today, but not later than now
    dispatch({ type: 'moveCompletion', completionId: completion.id, completedAt: when.toISOString() });
    onClose();
  };

  const quick = (offset: number, label: string) => {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    const v = isoDate(d);
    return (
      <button key={label} className="opt" aria-pressed={day === v} onClick={() => setDay(v)}>{label}</button>
    );
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="done-date-title" onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(43, 40, 56, .35)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 'var(--app-width)', background: '#fff', borderRadius: '28px 28px 0 0', padding: '18px 20px calc(24px + env(safe-area-inset-bottom, 0px))', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ width: 40, height: 5, borderRadius: 3, background: 'var(--line-strong)', alignSelf: 'center' }} aria-hidden="true" />
        <div>
          <h2 id="done-date-title" className="h" style={{ fontSize: 20 }}>When was it done?</h2>
          <div className="meta" style={{ marginTop: 2 }}>{taskName}</div>
        </div>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }} role="group" aria-label="Quick picks">
          {quick(0, 'Today')}{quick(1, 'Yesterday')}{quick(2, '2 days ago')}
        </div>
        <input className="field" type="date" aria-label="Day it was done" value={day} max={today} onChange={(e) => setDay(e.target.value)} />
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn outline" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
          <button className="btn" style={{ flex: 2 }} onClick={save} disabled={!day || day > today}>Save</button>
        </div>
      </div>
    </div>
  );
}
