import type { CSSProperties, ReactNode } from 'react';
import type { MemberColor, RoomTint } from '../domain/types';

/** Room tint (fill) + a stronger dot shade used in the cleaning plan. */
export const ROOM_TINTS: Record<RoomTint, { label: string; fill: string; dot: string }> = {
  sky: { label: 'Sky', fill: '#D6E9F8', dot: '#9CC9EE' },
  lilac: { label: 'Lilac', fill: '#E6DDF8', dot: '#B9A8E8' },
  peach: { label: 'Peach', fill: '#FBDCCD', dot: '#F4AE8E' },
  mint: { label: 'Mint', fill: '#D3EEDF', dot: '#8FD3B2' },
  butter: { label: 'Butter', fill: '#FBEFC4', dot: '#F2CE6B' },
  pink: { label: 'Pink', fill: '#F8DCEA', dot: '#EFA8C9' },
};

export const MEMBER_COLORS: Record<MemberColor, { bg: string; fg: string; bar: string }> = {
  sky: { bg: '#BFDDF5', fg: '#1E4A70', bar: '#9CC9EE' },
  peach: { bg: '#F9CDB8', fg: '#7A3B1E', bar: '#F4AE8E' },
  lilac: { bg: '#DCCFF5', fg: '#4E3D8C', bar: '#B9A8E8' },
  butter: { bg: '#F8E3A3', fg: '#6B4F05', bar: '#F2CE6B' },
  mint: { bg: '#C9EBDA', fg: '#1F5A45', bar: '#8FD3B2' },
  pink: { bg: '#F5CFE0', fg: '#7A2E52', bar: '#EFA8C9' },
};

/** UI icons */
export const ICON = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  clip: 'M7 4h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4h6v3H9zM9 13l2 2 4-4',
  sun: 'M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  check: 'M5 12.5 10 17 19 7',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 18l-6-6 6-6',
  right: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  pause: 'M9 5v14M15 5v14',
  play: 'M8 5l11 7-11 7z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  sparkle: 'M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8zM19 15l.8 1.7 1.7.8-1.7.8L19 20l-.8-1.7-1.7-.8 1.7-.8z',
  /** Single sparkle, centered in its box so it lines up with button text. */
  sparkleOne: 'M12 6l1.8 4.2L18 12l-4.2 1.8L12 18l-1.8-4.2L6 12l4.2-1.8z',
  family: 'M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.5 3.7 5.2',
};

export function Icon({ d, size = 22, style, strokeWidth, className }: {
  d: string; size?: number; style?: CSSProperties; strokeWidth?: number; className?: string;
}) {
  return (
    <svg className={'i' + (className ? ' ' + className : '')} viewBox="0 0 24 24" aria-hidden="true"
      style={{ width: size, height: size, strokeWidth, ...style }}>
      <path d={d} />
    </svg>
  );
}

export function RoomsGridIcon({ size = 22, style }: { size?: number; style?: CSSProperties }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true" style={{ width: size, height: size, ...style }}>
      <rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" />
    </svg>
  );
}

export function Svg({ children, size = 22, style }: { children: ReactNode; size?: number; style?: CSSProperties }) {
  return <svg className="i" viewBox="0 0 24 24" aria-hidden="true" style={{ width: size, height: size, ...style }}>{children}</svg>;
}
