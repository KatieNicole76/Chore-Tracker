import { useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store/store';
import { formatMin, isRealCompletion, isoDate, startOfDay } from '../domain/schedule';
import type { Completion } from '../domain/types';
import { Avatar, Decor, RoomIcon } from '../ui/components';
import { ICON, Icon } from '../ui/icons';
import { NotFound } from '../ui/NotFound';

const DAYS = 7;
const TYPE_LABEL = { upkeep: 'Upkeep', maintenance: 'Maintenance', oneTime: 'To-do' } as const;

function dayHeading(day: Date, today: Date): string {
  const diff = Math.round((startOfDay(today).getTime() - day.getTime()) / 864e5);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return day.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

/** What one person has checked off over the past week, newest first, grouped by day. */
export function MemberHistory() {
  const { memberId } = useParams();
  const { data, dispatch } = useStore();
  const nav = useNavigate();
  const member = data.members.find((m) => m.id === memberId);
  if (!member) return <NotFound what="Person" backTo="/family" backLabel="Back to family" />;

  const today = new Date();
  const since = startOfDay(today).getTime() - (DAYS - 1) * 864e5;
  const done = data.completions
    .filter((c) => c.memberId === member.id && isRealCompletion(c) && new Date(c.completedAt).getTime() >= since)
    .sort((a, b) => (a.completedAt < b.completedAt ? 1 : -1));
  const minutes = done.reduce((n, c) => n + c.minutes, 0);

  const byDay = new Map<string, Completion[]>();
  for (const c of done) {
    const key = isoDate(new Date(c.completedAt));
    byDay.set(key, [...(byDay.get(key) ?? []), c]);
  }

  const isMe = member.id === data.meId;
  const checkingOffAs = member.id === data.currentMemberId;

  return (
    <div className="screen compact" style={{ paddingTop: 14 }}>
      <Decor size={200} color="var(--sky-tint)" opacity={0.7} style={{ top: -90, right: -60 }} />
      <div>
        <button className="icon-btn" style={{ marginLeft: -10 }} aria-label="Back to family"
          onClick={() => (window.history.length > 1 ? nav(-1) : nav('/family'))}><Icon d={ICON.back} /></button>
      </div>

      <header style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: -6 }}>
        <Avatar member={member} size={64} />
        <div style={{ minWidth: 0 }}>
          <h1 className="title" style={{ lineHeight: 1.05 }}>{member.name}{isMe && <span className="meta" style={{ fontSize: 15 }}> (you)</span>}</h1>
          <div className="sub">Past week · {done.length} {done.length === 1 ? 'task' : 'tasks'} · {formatMin(minutes)}</div>
        </div>
      </header>

      {!isMe || !checkingOffAs ? (
        checkingOffAs ? (
          <div className="note" style={{ background: 'var(--mint-tint)', color: 'var(--mint-ink)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1 }}>Chores checked off on this device count for {member.name}.</span>
            <button className="btn outline" style={{ minHeight: 36, fontSize: 12, padding: '0 12px' }}
              onClick={() => dispatch({ type: 'setCurrentMember', memberId: data.meId })}>Switch back to me</button>
          </div>
        ) : (
          <button className="btn outline" style={{ alignSelf: 'flex-start', minHeight: 40, fontSize: 13 }}
            onClick={() => dispatch({ type: 'setCurrentMember', memberId: member.id })}>
            Check off chores as {isMe ? 'me' : member.name} on this device
          </button>
        )
      ) : null}

      {done.length === 0 && (
        <div className="card" style={{ padding: '22px 18px', textAlign: 'center' }}>
          <div className="h" style={{ fontSize: 17 }}>Nothing checked off yet this week</div>
          <div className="meta" style={{ marginTop: 4 }}>Chores {isMe ? 'you tick' : `${member.name} ticks`} off will show up here.</div>
        </div>
      )}

      {[...byDay.entries()].map(([key, list]) => (
        <section key={key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '0 4px' }}>
            <h2 className="lbl">{dayHeading(new Date(key + 'T12:00:00'), today)}</h2>
            <span className="meta" style={{ fontWeight: 700 }}>{formatMin(list.reduce((n, c) => n + c.minutes, 0))}</span>
          </div>
          <div className="card" style={{ padding: '4px 0' }}>
            {list.map((c) => {
              const task = data.tasks.find((t) => t.id === c.taskId);
              const room = task && data.rooms.find((r) => r.id === task.roomId);
              const time = new Date(c.completedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
              return (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px' }}>
                  {room ? <RoomIcon room={room} size={34} iconSize={18} /> : <span className="ri" style={{ width: 34, height: 34, background: 'var(--gray-tint)' }} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="task-name">{task?.name ?? 'Deleted task'}</div>
                    <div className="meta">{[room?.name, task && TYPE_LABEL[task.type], time].filter(Boolean).join(' · ')}</div>
                  </div>
                  <span className="meta" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{formatMin(c.minutes)}</span>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
