import { Link } from 'react-router-dom';
import { Decor, HouseIllustration } from './components';

/** Shown for links to rooms/tasks that were deleted (or never existed) instead of a blank or wrong screen. */
export function NotFound({ what, backTo, backLabel }: { what: string; backTo: string; backLabel: string }) {
  return (
    <div className="screen no-tabs" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 80, minHeight: '100vh' }}>
      <Decor size={220} color="var(--lilac-tint)" style={{ top: -110, right: -70 }} />
      <HouseIllustration />
      <h1 className="title">{what} not found</h1>
      <p className="meta" style={{ margin: 0, maxWidth: 280 }}>It may have been deleted, or the link is out of date.</p>
      <Link to={backTo} className="btn" style={{ marginTop: 8 }}>{backLabel}</Link>
    </div>
  );
}
