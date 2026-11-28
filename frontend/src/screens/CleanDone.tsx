import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { homeCleanScore } from '../domain/schedule';
import { HouseIllustration, RoomIcon } from '../ui/components';
import { sessionAreaLabel } from './CleanSession';

const CONFETTI: [number, number, string, string, number][] = [
  // w, h, color, position, rotate
  [12, 12, '#F2A097', 'top:90px;left:60px', 0], [14, 6, '#B9A8E8', 'top:70px;left:150px', 30],
  [10, 10, '#F2CE6B', 'top:120px;right:70px', 0], [16, 6, '#9CC9EE', 'top:60px;right:120px', -25],
  [8, 8, '#EFA8C9', 'top:180px;left:34px', 0], [14, 6, '#F4AE8E', 'top:210px;right:36px', 50],
  [9, 9, '#B9A8E8', 'top:400px;right:40px', 0], [14, 6, '#F2CE6B', 'top:430px;left:44px', -40],
  [10, 10, '#9CC9EE', 'top:470px;right:60px', 0],
];

function pos(s: string) {
  return Object.fromEntries(s.split(';').map((p) => p.split(':')));
}

export function CleanDone() {
  const { data, dispatch } = useStore();
  const nav = useNavigate();
  const stopped = !!(useLocation().state as { stopped?: boolean } | null)?.stopped;
  const s = data.session;
  if (!s) return <Navigate to="/" replace />;

  const minutes = s.doneTaskIds.reduce((n, id) => n + (data.tasks.find((t) => t.id === id)?.estimateMin ?? 0), 0);
  const gain = Math.max(0, homeCleanScore(data) - s.startScore);
  const area = sessionAreaLabel(s, data);
  const finish = (to: string) => { dispatch({ type: 'endSession' }); nav(to, { replace: true }); };

  const stat = (value: string | number, label: string) => (
    <span style={{ padding: '10px 14px', borderRadius: 16, background: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 76 }}>
      <b className="h" style={{ fontSize: 22 }}>{value}</b>
      <span style={{ fontSize: 12, color: 'var(--label)', fontWeight: 700 }}>{label}</span>
    </span>
  );

  return (
    <div style={{ position: 'relative', minHeight: '100vh', overflow: 'hidden', background: 'var(--mint-tint)', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingBottom: 160 }}>
      <span aria-hidden="true" style={{ position: 'absolute', width: 320, height: 320, borderRadius: '50%', background: '#C9EBDA', top: 120, left: '50%', marginLeft: -160 }} />
      {CONFETTI.map(([w, h, c, p, r], i) => (
        <span key={i} aria-hidden="true" style={{ position: 'absolute', width: w, height: h, borderRadius: Math.min(w, h) / 2, background: c, transform: `rotate(${r}deg)`, ...pos(p) }} />
      ))}

      <div style={{ position: 'relative', marginTop: stopped ? 70 : 150 }}>
        <HouseIllustration width={stopped ? 170 : 230} height={stopped ? 148 : 200} happy />
      </div>

      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '0 28px', textAlign: 'center', marginTop: 12 }}>
        <h1 className="h" style={{ fontSize: 40, lineHeight: 1.05 }}>{stopped ? 'Nice work!' : 'Yay, all done!'}</h1>
        <div style={{ fontSize: 16, color: 'var(--mint-ink)', fontWeight: 700 }}>
          {stopped ? `You finished ${s.doneTaskIds.length} ${s.doneTaskIds.length === 1 ? 'task' : 'tasks'}.` : `${area} is sparkling clean.`}
        </div>
      </div>

      {stopped ? (
        <div style={{ position: 'relative', alignSelf: 'stretch', margin: '20px 20px 0', background: '#fff', borderRadius: 22, padding: '6px 0' }}>
          {s.doneTaskIds.map((id) => {
            const t = data.tasks.find((x) => x.id === id);
            const room = t && data.rooms.find((r) => r.id === t.roomId);
            if (!t || !room) return null;
            return (
              <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px' }}>
                <RoomIcon room={room} size={32} iconSize={17} radius={10} />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span className="task-name">{t.name}</span>
                  <span className="meta">{room.name}</span>
                </span>
                <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 700 }}>{t.estimateMin} min</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ position: 'relative', display: 'flex', gap: 8, marginTop: 22 }}>
          {stat(minutes, 'minutes')}
          {stat(s.doneTaskIds.length, 'tasks')}
          {stat(`+${gain}%`, 'cleaner')}
        </div>
      )}

      <div style={{ position: 'absolute', left: 20, right: 20, bottom: 28, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button className="btn lg" onClick={() => finish('/')}>Back to home</button>
        <button onClick={() => finish('/clean')}
          style={{ minHeight: 48, borderRadius: 16, border: 0, background: 'none', font: '800 15px var(--font-body)', color: 'var(--mint-ink)' }}>Clean somewhere else</button>
      </div>
    </div>
  );
}
