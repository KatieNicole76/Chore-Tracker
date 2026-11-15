import { useState, type FormEvent } from 'react';
import { useAuthStore } from '../store/store';
import { Decor, HouseIllustration, LogoMark } from '../ui/components';

type Mode = 'signIn' | 'create' | 'join';

export function SignIn() {
  const { signIn, signUp, status } = useAuthStore();
  const [mode, setMode] = useState<Mode>('signIn');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [householdName, setHouseholdName] = useState('Our Home');
  const [inviteCode, setInviteCode] = useState('');
  const [sample, setSample] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'signIn') await signIn(username.trim(), password);
      else if (mode === 'create') await signUp({ username: username.trim(), password, name: name.trim() || username.trim(), householdName, sample });
      else await signUp({ username: username.trim(), password, name: name.trim() || username.trim(), inviteCode: inviteCode.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const tab = (m: Mode, label: string) => (
    <button type="button" className="seg" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(''); }}>{label}</button>
  );

  return (
    <div className="screen no-tabs" style={{ minHeight: '100vh', gap: 18, paddingTop: 40 }}>
      <Decor size={220} color="var(--blush-tint)" opacity={0.55} style={{ top: -110, right: -70 }} />
      <Decor size={160} color="var(--mint-tint)" opacity={0.7} style={{ top: 260, left: -90 }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <LogoMark />
        <span className="h" style={{ fontSize: 21 }}>Our Home</span>
      </div>

      <section style={{ borderRadius: 28, background: 'var(--mint-tint)', padding: 18, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <div className="display" style={{ fontSize: 30 }}>{mode === 'signIn' ? 'Welcome back' : mode === 'create' ? 'Set up your home' : 'Join your family'}</div>
          <div style={{ fontSize: 14, color: '#3D4B45', marginTop: 6 }}>A shared, gentle chore list for the whole family.</div>
        </div>
        <HouseIllustration width={100} height={84} />
      </section>

      <div className="segs" role="tablist" aria-label="Sign in or sign up">
        {tab('signIn', 'Sign in')}{tab('create', 'New home')}{tab('join', 'Join a home')}
      </div>

      <form onSubmit={submit} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {mode !== 'signIn' && (
          <div className="field-group">
            <label className="lbl" htmlFor="name">Your name</label>
            <input id="name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Alex" autoComplete="given-name" />
          </div>
        )}
        {mode === 'join' && (
          <div className="field-group">
            <label className="lbl" htmlFor="invite">Invite code</label>
            <input id="invite" className="field" value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="From the Family screen" autoCapitalize="characters" required />
          </div>
        )}
        {mode === 'create' && (
          <div className="field-group">
            <label className="lbl" htmlFor="hh">Home name</label>
            <input id="hh" className="field" value={householdName} onChange={(e) => setHouseholdName(e.target.value)} />
          </div>
        )}
        <div className="field-group">
          <label className="lbl" htmlFor="user">Username</label>
          <input id="user" className="field" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" required />
        </div>
        <div className="field-group">
          <label className="lbl" htmlFor="pw">Password</label>
          <input id="pw" className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'} required />
        </div>
        {mode === 'create' && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 700, minHeight: 44 }}>
            <input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--clean-progress)' }} />
            Start with sample rooms and chores
          </label>
        )}
        {error && <div role="alert" className="note" style={{ background: 'var(--blush-tint)', color: 'var(--blush-ink)' }}>{error}</div>}
        {status === 'error' && !error && (
          <div role="alert" className="note" style={{ background: 'var(--butter-tint)', color: 'var(--butter-ink)' }}>Can't reach the server right now. Try again in a moment.</div>
        )}
        <button className="btn lg" type="submit" disabled={busy} style={busy ? { opacity: 0.6 } : undefined}>
          {busy ? 'One moment…' : mode === 'signIn' ? 'Sign in' : mode === 'create' ? 'Create our home' : 'Join home'}
        </button>
      </form>
    </div>
  );
}
