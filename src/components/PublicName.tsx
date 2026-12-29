import { useState, type ReactNode } from 'react';
import type { Layout, PlacedBunker } from '../lib/types';
import { PUB_MAX, codesOn, hasCode } from '../lib/publicNames';
import NameCard from './NameCard';

/** Plan › Labels › Public: the name strangers see for a bunker. One with a code of ours in it is never saved. */
export default function PublicName({ layout, b, plain, icon, onName, onDone }: { layout: Layout; b: PlacedBunker; plain: string; icon: ReactNode; onName: (name: string) => void; onDone: () => void }) {
  const [typed, setTyped] = useState(b.pub ?? '');
  const bad = hasCode(typed, codesOn(layout));
  return (
    <NameCard x={b.x}>
      <div className="row gap-s wrap">
        {icon}
        <strong>Public name</strong>
        {b.twinId && <span className="muted small">Fills in on both ends.</span>}
        <button className="btn primary insp-done" onClick={onDone}>Done</button>
      </div>
      <input className="text-input" aria-label="Public name" autoFocus maxLength={PUB_MAX} placeholder={plain} value={typed} onChange={(e) => { setTyped(e.target.value); onName(e.target.value); }} />
      {bad
        ? <p className="error small" role="alert">That’s too close to one of our codes, so strangers see {plain} instead.</p>
        : <p className="muted small">Leave it empty for the plain name, {plain}.</p>}
    </NameCard>
  );
}
