import { useMemo, useState } from 'react';
import { Circle } from 'react-konva';
import type { BunkerType, Layout, PlacedBunker } from '../lib/types';
import FieldView, { useFit } from './FieldView';
import { MINE_MAX, nameMine, tagsOf, type Mine } from './myNames';

/** Scout › menu › Bunker names (Goldy's pick SN-B1): tap a bunker, and add what you call it. Our codes stay as they are. */
export default function BunkerNames({ layout, library, mine, onMine, onClose }: { layout: Layout; library: BunkerType[]; mine: Mine; onMine: (m: Mine) => void; onClose: () => void }) {
  const [wrapRef, fit, wrap] = useFit(true);
  const [at, setAt] = useState<string>();
  const tags = useMemo(() => tagsOf(layout, mine), [layout, mine]);
  const on = layout.bunkers.find((b) => b.id === at);
  const ours = on && tags.find((t) => t.id === on.id)?.ours;
  const pick = (cx: number, cy: number) => {
    const r = wrap.current!.getBoundingClientRect();
    const [px, py] = [(cx - r.left - fit.ox) / fit.scale, (cy - r.top - fit.oy) / fit.scale];
    const [x, y] = fit.turn ? [-py, px] : [px, py];
    const far = (b: PlacedBunker) => Math.hypot(b.x - x, b.y - y);
    const near = layout.bunkers.reduce<PlacedBunker | undefined>((a, b) => (!a || far(b) < far(a) ? b : a), undefined);
    setAt(near && far(near) * fit.scale < 28 ? near.id : undefined);
  };
  return (
    <div className="my-names" role="dialog" aria-label="Bunker names">
      <header>
        <h2>Bunker names</h2>
        <span className="mn-key"><i /> Our codes <i className="me" /> Yours</span>
        <button className="btn primary" onClick={onClose}>Done</button>
      </header>
      <div ref={wrapRef} className="mn-field" onClick={(e) => pick(e.clientX, e.clientY)}>
        <FieldView fit={fit} layout={layout} library={library} tags={tags}>
          {layout.bunkers.filter((b) => on && (b.id === on.id || b.id === on.twinId)).map((b) => <Circle key={b.id} x={b.x} y={b.y} radius={Math.max(22, fit.scale * 5) / fit.scale} stroke="#fde047" strokeWidth={3 / fit.scale} />)}
        </FieldView>
      </div>
      <div className="mn-card">
        {on ? (
          <>
            {ours && <p>Our code <b>{ours}</b></p>}
            <label>
              You call it
              <input key={on.id} className="text-input" autoFocus autoCapitalize="words" maxLength={MINE_MAX} value={mine[on.id] ?? ''} onChange={(e) => onMine(nameMine(mine, on, e.target.value))} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
            </label>
            <p className="muted small">{on.twinId ? 'Fills in on both ends. ' : ''}Only you see your names. Our codes never change.</p>
          </>
        ) : <p className="muted">Tap a bunker to add what you call it.</p>}
      </div>
    </div>
  );
}
