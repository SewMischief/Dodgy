import type { PlacedBunker } from '../lib/types';
import { colorsOf, isSolid, palette } from '../lib/library';

/**
 * The picked bunker's own colors (Goldy, Dec 20; any bunker, mirrored or not, since Dec 22): the field's Solid or
 * Split, picked here. Only this bunker changes, never its twin. Reset goes back to the field's colors.
 */
export default function OwnColors({ bunker, onChange }: { bunker: PlacedBunker; onChange: (patch: Pick<PlacedBunker, 'body' | 'cap'>) => void }) {
  const c = colorsOf(bunker);
  const pick = (label: string, value: string, set: (v: string) => void) => (
    <label className="fs-color small" aria-label={label}>
      <span className="fs-dot" style={{ background: value }} />
      <input type="color" value={value} onChange={(e) => set(e.target.value)} />
    </label>
  );
  return (
    <div className="own-colors" role="group" aria-label="This bunker's color">
      <b>Color</b>
      {isSolid(palette.body, palette.cap)
        ? pick('Its color', c.body, (v) => onChange({ body: v, cap: v }))
        : (
          <>
            {pick('Its body color', c.body, (v) => onChange({ body: v, cap: c.cap }))}
            {pick('Its tops color', c.cap, (v) => onChange({ body: c.body, cap: v }))}
          </>
        )}
      {(bunker.body || bunker.cap) && (
        <button className="btn small-btn" onClick={() => onChange({ body: undefined, cap: undefined })}>Reset</button>
      )}
    </div>
  );
}
