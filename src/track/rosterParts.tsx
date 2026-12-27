import { Ic, LINE_ICON } from '../lib/lineIcons';
import { useRef, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Avatar } from './badges';
import { POSITIONS, type Player } from './types';
import { iconName } from './iconShape';
import { cleanPbl, type PblKind } from '../lib/pbl';

// Player and staff editing pieces, shared by Build › Rosters and the team pages.

/** Shrinks a picked photo so 24 rosters still fit easily on the iPad. */
export function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = 192;
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      const ctx = c.getContext('2d');
      if (!ctx) return reject(new Error('no canvas'));
      // Square crop from the middle (a bit high, where faces usually are).
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = Math.max(0, (img.height - side) * 0.3);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, s, s);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('Could not open that picture.'));
    img.src = url;
  });
}

export function PhotoButton({ p, size, onPhoto }: { p: Player; size: number; onPhoto: (url: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <button className="ro-photo" onClick={() => ref.current?.click()} aria-label={`Photo of ${p.name || 'player'}`}>
      <Avatar p={p} size={size} />
      <span className="ro-cam" aria-hidden="true">{LINE_ICON.camera}</span>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onPhoto(await readPhoto(f));
        }}
      />
    </button>
  );
}

export function PositionPicker({ value, onChange }: { value?: string; onChange: (v?: string) => void }) {
  return (
    <span className="ro-pos">
      {POSITIONS.map((pos) => (
        <button key={pos} className={'ro-chip' + (value === pos ? ' on' : '')} onClick={() => onChange(value === pos ? undefined : pos)}>
          {pos}
        </button>
      ))}
    </span>
  );
}

/** Edits one player. The name is saved when you leave the box (notes follow players by name). Delete sits apart, at the bottom. */
/** pbl: show the PBLeagues number field (the Library's rosters, Plan B step 5). */
export function PlayerSheet({ player: p, pbl, onChange, onDelete, onClose }: { player: Player; pbl?: boolean; onChange: (p: Player) => void; onDelete: () => void; onClose: () => void }) {
  const [name, setName] = useState(p.name);
  const saveName = () => name.trim() !== p.name && onChange({ ...p, name: name.trim() });
  return (
    <Sheet title={p.name || 'New player'} onClose={() => { saveName(); onClose(); }}>
      <div className="row gap">
        <PhotoButton p={p} size={84} onPhoto={(photo) => onChange({ ...p, photo })} />
        <div style={{ flex: 1 }}>
          <label className="field-label">Name</label>
          <input className="text-input" value={name} placeholder="Player name" onChange={(e) => setName(e.target.value)} onBlur={saveName} autoFocus={!p.name} />
        </div>
        <div style={{ width: 96 }}>
          <label className="field-label">Number</label>
          <input className="text-input" inputMode="numeric" value={p.number} placeholder="#" onChange={(e) => onChange({ ...p, number: e.target.value })} />
        </div>
      </div>
      {pbl && <PblField kind="player" value={p.pbl} onChange={(v) => onChange({ ...p, pbl: v })} />}
      <label className="field-label">Name on the field</label>
      <input className="text-input" value={p.display ?? ''} placeholder={iconName(name)} onChange={(e) => onChange({ ...p, display: e.target.value.trim() ? e.target.value : undefined })} />
      <label className="field-label">Position</label>
      <PositionPicker value={p.position} onChange={(position) => onChange({ ...p, position })} />
      <label className="field-label">Roster note</label>
      <textarea className="text-input" rows={2} value={p.notes ?? ''} placeholder="One line that shows on the roster" onChange={(e) => onChange({ ...p, notes: e.target.value })} />
      <div className="sheet-actions">
        <button className="btn primary" onClick={() => { saveName(); onClose(); }}>Done</button>
      </div>
      <div className="sheet-danger">
        <button className="btn ghost danger-text" onClick={onDelete}>Delete player</button>
        <span className="spacer" />
        {p.photo && <button className="btn ghost" onClick={() => onChange({ ...p, photo: undefined })}>Remove photo</button>}
      </div>
    </Sheet>
  );
}

export function People({ title, names, onChange }: { title: string; names: string[]; onChange: (n: string[]) => void }) {
  const [adding, setAdding] = useState('');
  return (
    <div>
      <div className="ro-sec">{title}</div>
      <div className="ro-names">
        {names.map((n, i) => (
          <span key={n + i} className="ro-name-chip">
            {n}
            <button onClick={() => onChange(names.filter((_, j) => j !== i))} aria-label={`Remove ${n}`}><Ic n="cross" /></button>
          </span>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (adding.trim()) onChange([...names, adding.trim()]);
            setAdding('');
          }}
        >
          <input className="ro-add-name" value={adding} placeholder={`+ Add ${title === 'Coaches' ? 'coach' : 'staff'}`} onChange={(e) => setAdding(e.target.value)} onBlur={() => {
            if (adding.trim()) onChange([...names, adding.trim()]);
            setAdding('');
          }} />
        </form>
      </div>
    </div>
  );
}

/**
 * A PBLeagues number (Plan B step 5). For a player only the first 5 digits are kept as they're typed, so the
 * private last 4 never reach the app.
 */
export function PblField({ kind, value, onChange }: { kind: PblKind; value?: string; onChange: (v: string | undefined) => void }) {
  return (
    <>
      <label className="field-label">PBLeagues number</label>
      <input className="text-input" inputMode="numeric" value={value ?? ''} placeholder={kind === 'player' ? 'First 5 digits' : 'Team number'} onChange={(e) => onChange(cleanPbl(e.target.value, kind))} />
      {kind === 'player' && <p className="muted small">Only the first 5 digits are kept. The last 4 are private and never saved.</p>}
    </>
  );
}
