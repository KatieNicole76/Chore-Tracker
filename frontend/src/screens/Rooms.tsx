import { Link } from 'react-router-dom';
import { useData } from '../store/store';
import { cleanStatus, maintenanceDueCount, maintenanceFor, roomCleanScore, scoredUpkeepFor } from '../domain/schedule';
import { Decor, ProgressBar, RoomIcon, STATUS } from '../ui/components';
import { ICON, Icon } from '../ui/icons';

export function Rooms() {
  const data = useData();
  const floors = [...data.floors].sort((a, b) => a.sortOrder - b.sortOrder);
  const taskCount = data.tasks.filter((t) => t.type === 'upkeep' && !t.archived).length;
  const maintCount = maintenanceFor(null, data.tasks).length;

  return (
    <div className="screen compact">
      <Decor size={180} color="var(--cream)" opacity={0.7} style={{ top: -80, right: -50 }} />
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1 className="title">Rooms</h1>
          <div className="sub">{data.rooms.length} rooms · {taskCount} tasks · {maintCount} maintenance</div>
        </div>
        <Link to="/rooms/new" aria-label="Add room" className="icon-btn boxed"><Icon d={ICON.plus} /></Link>
      </header>

      {floors.map((f) => {
        const rooms = data.rooms.filter((r) => r.floorId === f.id).sort((a, b) => a.sortOrder - b.sortOrder);
        return (
          <section key={f.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="section-title">{f.name}</h2>
              {rooms.length > 0 && (
                <Link to={`/clean?floor=${f.id}`} className="btn pill"><Icon d={ICON.sparkleOne} size={16} />Clean {f.name.toLowerCase()}</Link>
              )}
            </div>
            {rooms.length === 0 && <div className="meta">No rooms on this floor yet.</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              {rooms.map((r) => {
                const hasUpkeep = scoredUpkeepFor(r.id, data.tasks).length > 0;
                const score = roomCleanScore(r.id, data);
                const st = STATUS[cleanStatus(score)];
                const due = maintenanceDueCount(r.id, data);
                return (
                  <Link key={r.id} to={`/rooms/${r.id}`} className="room-card"
                    style={{ background: '#fff', border: '1.5px solid var(--line)', borderRadius: 22, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 800, minWidth: 0 }}>
                      <RoomIcon room={r} size={30} iconSize={17} radius={10} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 800, color: 'var(--muted)' }}>
                        <span style={{ color: hasUpkeep ? st.ink : 'var(--muted)' }}>{hasUpkeep ? st.label : 'No upkeep yet'}</span>
                        {hasUpkeep && <span>{score}%</span>}
                      </div>
                      <ProgressBar pct={hasUpkeep ? score : 0} color={st.fill} height={7} />
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>
                      {due > 0
                        ? <><b className="h" style={{ fontSize: 15, color: 'var(--lilac-ink)', marginRight: 2 }}>{due}</b> maintenance {due === 1 ? 'task' : 'tasks'} due</>
                        : 'No maintenance tasks due'}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
