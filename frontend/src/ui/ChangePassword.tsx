import { useState, type FormEvent } from 'react';
import { apiFetch } from '../api';

/** Small form for replacing a password (e.g. the temporary one from the household import). */
export function ChangePassword({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/users/me/password/', { method: 'POST', body: JSON.stringify({ current, new: next }) });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "That didn't work. Please try again.");
        return;
      }
      setSaved(true);
      setTimeout(onDone, 1200);
    } catch {
      setError("Can't reach the server right now.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label className="lbl" htmlFor="pw-current">Current password</label>
      <input id="pw-current" className="field" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
      <label className="lbl" htmlFor="pw-new">New password</label>
      <input id="pw-new" className="field" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} />
      {error && <div role="alert" className="note" style={{ background: 'var(--blush-tint)', color: 'var(--blush-ink)' }}>{error}</div>}
      {saved && <div role="status" className="note" style={{ background: 'var(--mint-tint)', color: 'var(--mint-ink)' }}>Password changed.</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" style={{ flex: 1 }} type="submit" disabled={busy || saved}>Save password</button>
        <button className="btn outline" type="button" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
