import { useState } from 'react';
import { newId, useStore } from '../store/store';
import type { MemberColor } from '../domain/types';
import { formatMin, formatMinShort, isRealCompletion, startOfWeek } from '../domain/schedule';
import { Link } from 'react-router-dom';
import { Avatar, Crown, Decor, ProgressBar } from '../ui/components';
import { ICON, Icon, MEMBER_COLORS } from '../ui/icons';

export function Family() {
  const { data, dispatch } = useStore();
  const [panel, setPanel] = useState<'invite' | 'add' | null>(null);
  const [copied, setCopied] = useState(false);
  const [kidName, setKidName] = useState('');
  const [kidRole, setKidRole] = useState<'kid' | 'adult'>('kid');
  const code = data.household.inviteCode ?? '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };
  const addMember = () => {
    const n = kidName.trim();
    if (!n) return;
    const colors: MemberColor[] = ['sky', 'peach', 'lilac', 'butter', 'mint', 'pink'];
    const used = new Set(data.members.map((m) => m.color));
    dispatch({ type: 'addMember', member: {
      id: newId('m'), householdId: data.household.id, name: n, initial: n[0].toUpperCase(), role: kidRole,
      color: colors.find((c) => !used.has(c)) ?? colors[data.members.length % colors.length], hasLogin: false,
    } });
    setKidName('');
    setPanel(null);
  };
  const weekStart = startOfWeek(new Date()).getTime();
  // Only real check-offs count (not the starting "last done" dates from a sample home or import).
  const week = data.completions.filter((c) => isRealCompletion(c) && new Date(c.completedAt).getTime() >= weekStart);
  const typeOf = (taskId: string) => data.tasks.find((t) => t.id === taskId)?.type;

  const totals = data.members.map((m) => {
    const mine = week.filter((c) => c.memberId === m.id);
    return {
      member: m,
      minutes: mine.reduce((n, c) => n + c.minutes, 0),
      tasks: mine.length,
      maint: mine.filter((c) => typeOf(c.taskId) === 'maintenance').length,
    };
  });
  const all = totals.reduce((n, t) => n + t.minutes, 0);
  const top = Math.max(...totals.map((t) => t.minutes));

  const tag = (role: string, age?: number) => (role === 'admin' ? 'Admin' : role === 'kid' ? `Kid${age ? ' · ' + age : ''}` : null);

  return (
    <div className="screen">
      <Decor size={200} color="var(--sky-tint)" opacity={0.7} style={{ top: -90, right: -60 }} />
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1 className="title">Family</h1>
          <div className="sub">{data.household.name} · {data.members.length} members</div>
        </div>
        <button className="btn" style={{ minHeight: 44, padding: '0 16px', fontSize: 14, gap: 6 }} aria-expanded={panel === 'invite'}
          onClick={() => setPanel(panel === 'invite' ? null : 'invite')}><Icon d={ICON.plus} size={18} />Invite</button>
      </header>

      {panel === 'invite' && (
        <section className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 className="lbl">Invite code</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="h" style={{ fontSize: 28, letterSpacing: '.08em', flex: 1 }}>{code}</span>
            <button className="btn outline" style={{ minHeight: 40, fontSize: 13 }} onClick={copy}>{copied ? 'Copied!' : 'Copy'}</button>
          </div>
          <p className="meta" style={{ margin: 0 }}>On their phone, they open Our Home, tap <b>Join a home</b> and enter this code.</p>
          <button className="add-link" style={{ padding: 0, minHeight: 40, color: 'var(--lilac-ink)' }} onClick={() => setPanel('add')}>
            <Icon d={ICON.plus} size={18} />Add someone without a phone (like a young kid)
          </button>
        </section>
      )}
      {panel === 'add' && (
        <section className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="lbl" htmlFor="kidname">Name</label>
          <input id="kidname" className="field" value={kidName} onChange={(e) => setKidName(e.target.value)} placeholder="e.g. Leo" autoFocus
            onKeyDown={(e) => e.key === 'Enter' && addMember()} />
          <div className="segs" role="group" aria-label="Kid or adult">
            {(['kid', 'adult'] as const).map((r) => (
              <button key={r} className="seg" aria-selected={kidRole === r} aria-pressed={kidRole === r} onClick={() => setKidRole(r)}>{r === 'kid' ? 'Kid' : 'Adult'}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" style={{ flex: 1 }} onClick={addMember} disabled={!kidName.trim()}>Add to family</button>
            <button className="btn outline" onClick={() => setPanel(null)}>Cancel</button>
          </div>
        </section>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2 className="section-title">This week's totals</h2>
          <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 700 }}>{formatMin(all)} done</span>
        </div>
        <div className="card" style={{ overflow: 'hidden' }}>
          {totals.map((t, i) => {
            const isTop = t.minutes > 0 && t.minutes === top;
            const isMe = t.member.id === data.meId;
            const role = tag(t.member.role, t.member.age);
            return (
              <Link key={t.member.id} to={`/family/${t.member.id}`}
                aria-label={`${t.member.name}${isMe ? ' (you)' : ''}: ${t.tasks} tasks, ${formatMin(t.minutes)} this week. See what they've done.`}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 10px 12px 14px', borderBottom: i < totals.length - 1 ? '1.5px solid var(--divider)' : 0, background: isTop ? '#FFFBEC' : 'transparent' }}>
                <span style={{ position: 'relative', flex: 'none', paddingTop: isTop ? 6 : 0 }}>
                  {isTop && <Crown />}
                  <Avatar member={t.member} size={46} ring={isTop} />
                </span>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 15, fontWeight: 800 }}>{t.member.name}</span>
                    {role && <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: 'var(--gray-tint)', color: 'var(--gray-ink)' }}>{role}</span>}
                    {isMe && <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: 'var(--mint-tint)', color: 'var(--mint-ink)' }}>You</span>}
                    <span style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--muted)', fontWeight: 700 }}>{formatMinShort(t.minutes)}</span>
                  </div>
                  <ProgressBar pct={all ? (t.minutes / all) * 100 : 0} color={MEMBER_COLORS[t.member.color].bar} height={7} />
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {t.tasks} {t.tasks === 1 ? 'task' : 'tasks'} done{t.maint ? ` · ${t.maint} maintenance` : ''}
                  </div>
                </div>
                <Icon d={ICON.right} size={18} style={{ color: 'var(--chevron)' }} />
              </Link>
            );
          })}
        </div>
        <p className="meta" style={{ margin: '4px 4px 0' }}>Tap a person to see what they've done this past week.</p>
      </section>

    </div>
  );
}
