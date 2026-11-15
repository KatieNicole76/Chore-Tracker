import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ICON, Icon } from './icons';

/**
 * Task row. Tapping anywhere on the row checks the task off (or undoes it);
 * only the arrow on the right opens the task's settings.
 */
export function TaskRow({ name, meta, done, onToggle, trailing, aside, editTo, pad = '4px 4px 4px 4px' }: {
  name: string; meta?: ReactNode; done: boolean; onToggle: () => void;
  /** Shown inside the tappable row. */
  trailing?: ReactNode;
  /** Its own control, outside the tappable row (e.g. the Done chip). */
  aside?: ReactNode;
  editTo?: string; pad?: string;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 2, padding: pad }}>
      <button className="row-hit" onClick={onToggle} aria-pressed={done} aria-label={(done ? 'Undo ' : 'Mark done: ') + name}>
        <span className={'chk' + (done ? ' on' : '')} aria-hidden="true">
          <span><Icon d={ICON.check} size={14} strokeWidth={3} /></span>
        </span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className={'task-name' + (done ? ' done' : '')}>{name}</span>
          {meta !== undefined && <span className="meta">{meta}</span>}
        </span>
        {trailing}
      </button>
      {aside}
      {editTo && (
        <Link to={editTo} className="icon-btn row-edit" aria-label={`Edit ${name}`} title="Task settings">
          <Icon d={ICON.right} size={18} />
        </Link>
      )}
    </div>
  );
}
