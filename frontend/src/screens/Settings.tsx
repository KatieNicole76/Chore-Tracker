import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { Avatar, Decor } from '../ui/components';
import { ICON, Icon } from '../ui/icons';
import { ChangePassword } from '../ui/ChangePassword';

/** Crops the picked image to a centered square and shrinks it to 256px JPEG (usually 15–40 KB). */
async function toAvatarDataUrl(file: File, size = 256): Promise<string> {
  const { source, width, height, done } = await loadImage(file);
  try {
    const side = Math.min(width, height);
    const sx = (width - side) / 2;
    const sy = (height - side) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, size, size);
    g.drawImage(source, sx, sy, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    done();
  }
}

/**
 * Opens a picked photo for drawing. createImageBitmap is the sturdy path (it also applies the
 * phone's rotation); older browsers fall back to an <img> load event, with a timeout so a bad
 * file can never leave the button stuck.
 */
async function loadImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, done: () => bmp.close() };
    } catch { /* fall back below */ }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 15000);
    img.onload = () => { clearTimeout(timer); resolve(); };
    img.onerror = () => { clearTimeout(timer); reject(new Error('unreadable')); };
    img.src = url;
  });
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

const sectionTitle = { margin: '0 4px' } as const;

export function Settings() {
  const { data, dispatch, signOut } = useStore();
  const nav = useNavigate();
  const me = data.members.find((m) => m.id === data.meId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState('');
  const [homeName, setHomeName] = useState(data.household.name);
  const [savedName, setSavedName] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const pickPhoto = async (file: File | undefined) => {
    setPhotoError('');
    if (!file || !me) return;
    if (!file.type.startsWith('image/')) { setPhotoError('Please choose an image.'); return; }
    try {
      const photo = await toAvatarDataUrl(file);
      dispatch({ type: 'updateMember', memberId: me.id, patch: { photo } });
    } catch {
      setPhotoError("That image couldn't be opened. Try a JPEG or PNG.");
    }
  };

  const nameChanged = homeName.trim() && homeName.trim() !== data.household.name;
  const saveName = () => {
    if (!nameChanged) return;
    dispatch({ type: 'renameHousehold', name: homeName.trim() });
    setSavedName(true);
    setTimeout(() => setSavedName(false), 1500);
  };

  return (
    <div className="screen no-tabs" style={{ paddingTop: 14 }}>
      <Decor size={200} color="var(--lilac-tint)" style={{ top: -90, right: -60 }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button className="icon-btn" style={{ marginLeft: -10 }} aria-label="Back" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))}>
          <Icon d={ICON.back} />
        </button>
        <h1 className="title">Settings</h1>
      </div>

      {/* Profile */}
      <section className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <button onClick={() => fileRef.current?.click()} aria-label="Change your photo"
          style={{ border: 0, padding: 0, background: 'none', position: 'relative', borderRadius: '50%' }}>
          <Avatar member={me} size={96} />
          <span aria-hidden="true" style={{ position: 'absolute', right: -2, bottom: -2, width: 32, height: 32, borderRadius: '50%', background: 'var(--ink)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '3px solid #fff' }}>
            <svg className="i" viewBox="0 0 24 24" style={{ width: 15, height: 15 }}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          </span>
        </button>
        <div className="h" style={{ fontSize: 20 }}>{me?.name}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn outline" style={{ minHeight: 40, fontSize: 13 }} onClick={() => fileRef.current?.click()}>
            {me?.photo ? 'Change photo' : 'Add a photo'}
          </button>
          {me?.photo && (
            <button className="btn outline" style={{ minHeight: 40, fontSize: 13 }}
              onClick={() => me && dispatch({ type: 'updateMember', memberId: me.id, patch: { photo: '' } })}>
              Remove
            </button>
          )}
        </div>
        {photoError && <div role="alert" className="note" style={{ background: 'var(--blush-tint)', color: 'var(--blush-ink)' }}>{photoError}</div>}
        <input ref={fileRef} type="file" accept="image/*" hidden
          onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
      </section>

      {/* Household */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 className="lbl" style={sectionTitle}>Household</h2>
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label className="lbl" htmlFor="home-name">Home name</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input id="home-name" className="field" value={homeName} maxLength={80}
              onChange={(e) => setHomeName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveName()} style={{ flex: 1 }} />
            <button className="btn" style={{ minHeight: 50, borderRadius: 14 }} onClick={saveName} disabled={!nameChanged}>
              {savedName ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>
      </section>

      {/* Account */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 className="lbl" style={sectionTitle}>Account</h2>
        {changingPassword ? (
          <ChangePassword onDone={() => setChangingPassword(false)} />
        ) : (
          <div className="card" style={{ overflow: 'hidden' }}>
            <button className="mi" style={{ width: '100%', padding: '0 16px', minHeight: 54, borderRadius: 0 }} onClick={() => setChangingPassword(true)}>
              <span style={{ flex: 1 }}>Change password</span>
              <Icon d={ICON.right} size={18} style={{ color: 'var(--chevron)' }} />
            </button>
            <div style={{ height: 1.5, background: 'var(--divider)' }} />
            <button className="mi" style={{ width: '100%', padding: '0 16px', minHeight: 54, borderRadius: 0, color: 'var(--blush-ink)' }} onClick={signOut}>
              <span style={{ flex: 1 }}>Sign out</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
