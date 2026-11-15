import type { CSSProperties, ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import type { Member, Room } from '../domain/types';
import type { CleanStatus } from '../domain/schedule';
import { ICON, Icon, MEMBER_COLORS, ROOM_TINTS, RoomsGridIcon } from './icons';
import { useRoomIcon } from './roomIcons';

/* ---------- Logo & illustrations ---------- */

export function LogoMark({ size = 42 }: { size?: number }) {
  const inner = Math.round(size * 0.62);
  return (
    <span style={{ width: size, height: size, borderRadius: size / 3, background: 'var(--mint-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
      <svg width={inner} height={inner} viewBox="0 0 24 24" aria-hidden="true">
        {/* Whole house in pastel purple with a darker purple outline */}
        <path d="M5.5 19.5V10.2L12 5l6.5 5.2v9.3z" fill="#DCD2F7" stroke="#4E3D8C" strokeWidth="2" strokeLinejoin="round" />
        <path d="M3 11 12 4l9 7" fill="none" stroke="#4E3D8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12 17.4c-1.7-1.1-2.7-2-2.7-3.1a1.35 1.35 0 0 1 2.7-.4 1.35 1.35 0 0 1 2.7.4c0 1.1-1 2-2.7 3.1z" fill="#F08F84" />
      </svg>
    </span>
  );
}

export function HouseIllustration({ width = 124, height = 104, happy = false }: { width?: number; height?: number; happy?: boolean }) {
  const dy = happy ? 4 : 0;
  return (
    <svg width={width} height={height} viewBox={`0 0 124 ${104 + dy}`} role="img" aria-label="Illustration of a little house">
      {happy && <>
        <path d="M18 22l1.6 3.8 3.8 1.6-3.8 1.6L18 32.8l-1.6-3.8-3.8-1.6 3.8-1.6z" fill="#fff" />
        <path d="M108 40l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z" fill="#fff" />
      </>}
      <circle cx={happy ? 102 : 104} cy={happy ? 14 : 18} r={happy ? 10 : 12} fill="#FDF0C2" />
      <ellipse cx="62" cy={98 + dy} rx={happy ? 56 : 58} ry="6" fill={happy ? '#A8DCC4' : '#BFE6D3'} />
      <g transform={`translate(0 ${dy})`}>
        <rect x="84" y="22" width="11" height="20" rx="2" fill="#F4A9A0" />
        <rect x="22" y="50" width="80" height="48" rx="6" fill="#fff" />
        <path d="M12 56 62 16l50 40" fill="#F9CDB8" />
        <path d="M12 56 62 16l50 40" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M62 46c-3.6-2.3-5.8-4.3-5.8-6.6a2.9 2.9 0 0 1 5.8-.8 2.9 2.9 0 0 1 5.8.8c0 2.3-2.2 4.3-5.8 6.6z" fill="#F08F84" />
        {/* Door: rounded top, flat bottom sitting flush with the bottom of the house */}
        <path d="M53 98V77a9 9 0 0 1 18 0v21z" fill="#B9A8E8" />
        <rect x="31" y="62" width="15" height="14" rx="4" fill="#BFDDF5" />
        <rect x="78" y="62" width="15" height="14" rx="4" fill="#BFDDF5" />
        {happy && <path d="M34 88q4 3 8 0M82 88q4 3 8 0" fill="none" stroke="#F2A097" strokeWidth="2" strokeLinecap="round" />}
      </g>
    </svg>
  );
}

export function Crown() {
  return (
    <svg width="30" height="22" viewBox="0 0 30 22" role="img" aria-label="Crown: most time cleaning this week"
      style={{ position: 'absolute', top: -10, left: 1, transform: 'rotate(-12deg)' }}>
      <path d="M3 18 1.5 6l7 5L15 2l6.5 9 7-5L27 18z" fill="#F7D46A" stroke="#C9971F" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="1.5" cy="6" r="1.8" fill="#F08F84" /><circle cx="15" cy="2" r="1.8" fill="#B9A8E8" />
      <circle cx="28.5" cy="6" r="1.8" fill="#9CC9EE" /><rect x="3" y="16" width="24" height="4" rx="1.5" fill="#EFC24E" />
    </svg>
  );
}

export function Decor({ size, color, opacity = 1, style }: { size: number; color: string; opacity?: number; style: CSSProperties }) {
  return <span aria-hidden="true" className="decor" style={{ width: size, height: size, background: color, opacity, ...style }} />;
}

/* ---------- Atoms ---------- */

/**
 * A person's avatar: their photo if they have one, otherwise their initial on their color.
 * No member = "Anyone" (dashed +). `ring` = the gold top-cleaner ring; `shadow` = a custom ring (e.g. selected).
 */
export function Avatar({ member, size = 28, ring, shadow }: { member: Member | null | undefined; size?: number; ring?: boolean; shadow?: string }) {
  const fs = Math.round(size * 0.36);
  if (!member) {
    return <span className="av" title="Anyone" style={{ width: size, height: size, fontSize: fs, background: '#fff', color: 'var(--muted)', border: '1.5px dashed var(--ring)', boxShadow: shadow }}>+</span>;
  }
  const c = MEMBER_COLORS[member.color];
  const ringShadow = shadow ?? (ring ? '0 0 0 3px #F7D46A' : undefined);
  if (member.photo) {
    return (
      <img className="av" src={member.photo} alt="" title={member.name} width={size} height={size}
        style={{ width: size, height: size, objectFit: 'cover', background: c.bg, boxShadow: ringShadow }} />
    );
  }
  return (
    <span className="av" title={member.name}
      style={{ width: size, height: size, fontSize: fs, background: c.bg, color: c.fg, boxShadow: ringShadow }}>
      {member.initial}
    </span>
  );
}

export type ChipTone = 'clean' | 'due' | 'care' | 'later' | 'ready' | 'done';
const CHIP: Record<ChipTone, CSSProperties> = {
  clean: { background: 'var(--mint-tint)', color: 'var(--mint-ink)' },
  done: { background: 'var(--mint-tint)', color: 'var(--mint-ink)' },
  due: { background: 'var(--butter-tint)', color: 'var(--butter-ink)' },
  care: { background: 'var(--blush-tint)', color: 'var(--blush-ink)' },
  later: { background: 'var(--gray-tint)', color: 'var(--gray-ink)' },
  ready: { background: 'var(--lilac-tint)', color: 'var(--lilac-ink)' },
};
export function Chip({ tone, children, onClick, label }: { tone: ChipTone; children: ReactNode; onClick?: () => void; label?: string }) {
  if (onClick) {
    return <button className="chip chip-tap" style={CHIP[tone]} onClick={onClick} aria-label={label}>{children}</button>;
  }
  return <span className="chip" style={CHIP[tone]}>{children}</span>;
}

export const STATUS: Record<CleanStatus, { label: string; fill: string; ink: string }> = {
  clean: { label: 'Clean', fill: 'var(--clean)', ink: 'var(--mint-ink)' },
  due: { label: 'Due', fill: 'var(--due)', ink: 'var(--butter-ink)' },
  care: { label: 'Needs care', fill: 'var(--care)', ink: 'var(--blush-ink)' },
};

export function ProgressBar({ pct, color, height = 8 }: { pct: number; color: string; height?: number }) {
  return <div className="bar" style={{ height }}><span style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} /></div>;
}

export function CheckButton({ done, name, onToggle }: { done: boolean; name: string; onToggle: () => void }) {
  return (
    <button className={'chk' + (done ? ' on' : '')} aria-label={(done ? 'Undo ' : 'Mark done: ') + name} aria-pressed={done} onClick={onToggle}>
      <span><Icon d={ICON.check} size={14} strokeWidth={3} /></span>
    </button>
  );
}

export function RoomIcon({ room, size = 36, iconSize, radius }: { room: Pick<Room, 'icon' | 'tint'>; size?: number; iconSize?: number; radius?: number }) {
  return (
    <span className="ri" style={{ width: size, height: size, borderRadius: radius ?? Math.round(size / 3), background: ROOM_TINTS[room.tint].fill }}>
      <RoomGlyph icon={room.icon} size={iconSize ?? Math.round(size * 0.5)} />
    </span>
  );
}

/** A room's icon: one of the SVGs in src/rooms, evened out and drawn in the current text color. */
export function RoomGlyph({ icon, size }: { icon: string; size: number }) {
  const n = useRoomIcon(icon);
  if (!n) return <span aria-hidden="true" style={{ width: size, height: size, flex: 'none' }} />;
  return (
    <svg aria-hidden="true" viewBox={n.viewBox} width={size} height={size} style={{ flex: 'none', display: 'block' }}
      dangerouslySetInnerHTML={{ __html: n.body }} />
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="segs" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} className="seg" role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

/** A row of toggle options (aria-pressed). */
export function OptionGrid<T extends string | number>({ value, options, onChange, columns, label, onStyle }: {
  value: T; options: { id: T; label: ReactNode }[]; onChange: (v: T) => void; columns: number; label: string;
  onStyle?: (id: T) => CSSProperties | undefined;
}) {
  return (
    <div className="grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.id)} className="opt" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          style={value === o.id ? onStyle?.(o.id) : undefined}>{o.label}</button>
      ))}
    </div>
  );
}

/* ---------- Navigation ---------- */

export function TabBar() {
  const cls = ({ isActive }: { isActive: boolean }) => 'tab' + (isActive ? ' active' : '');
  return (
    <nav className="tabs" aria-label="Main">
      <NavLink to="/" end className={cls}><Icon d={ICON.home} /><span>Today</span></NavLink>
      <NavLink to="/rooms" className={cls}><RoomsGridIcon /><span>Rooms</span></NavLink>
      <NavLink to="/maintenance" className={cls}><Icon d={ICON.clip} /><span>Maintenance</span></NavLink>
      <NavLink to="/family" className={cls}><Icon d={ICON.family} /><span>Family</span></NavLink>
    </nav>
  );
}

export function FormHeader({ title, onCancel, onSave, canSave = true }: { title: string; onCancel: () => void; onSave: () => void; canSave?: boolean }) {
  return (
    <div className="form-head">
      <button className="cancel" onClick={onCancel}>Cancel</button>
      <h1 className="h" style={{ fontSize: 18 }}>{title}</h1>
      <button className="save" onClick={onSave} disabled={!canSave}>Save</button>
    </div>
  );
}
