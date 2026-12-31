import { useEffect, useState } from 'react';
import { loadLayout, newId } from '../lib/store';
import type { BunkerType, Layout } from '../lib/types';
import type { OurRun } from '../play/setup';
import FieldThumb from '../sandbox/FieldThumb';
import BreakoutEditor from './BreakoutEditor';
import { BreakoutLines, RUNNER } from './BreakoutLines';
import { lastBeat, moveOf, spotAfter, type Played } from './breakoutPlay';
import QuickButton from './QuickButton';
import { shotFrom } from './runs';
import { loadBreakouts, saveBreakouts, saveInTurns } from './store';
import { forPlay, inTurns, nameOf } from './taught';
import { breakoutTeam, isUprising } from './logic';
import type { Breakout } from './types';
import './track.css';

// Play's breakouts: which of a layout's saved ones our team runs, and which position in it is yours (Goldy, Dec 30: "we can
// choose one for our team to run", "and our position in it"). On Random, both teams take turns with them. They're the same
// saved breakouts as Scout's and Plan's, drawn in the same screen.

/** The breakout from above, with its lanes. Your position stands out. */
function Picture({ layout, b, you, onPick }: { layout?: Layout; b: Played; you: number; onPick: (i: number) => void }) {
  const steps = (i: number) => Array.from({ length: lastBeat(b, i) }, (_, k) => ({ m: moveOf(b, i, k + 1), from: spotAfter(b, i, k) }));
  const order = b.slots.map((_, i) => i).sort((p, q) => +(p === you) - +(q === you));
  return (
    <FieldThumb id={b.layoutId} layout={layout && { ...layout, marks: [] }} tone="day" view={[-4, 0, 154, 120]} className="tb-pic">
      {order.map((i) => {
        const [x, y] = spotAfter(b, i, 99);
        return (
          <g key={i} opacity={i === you ? 1 : 0.75} onClick={() => onPick(i)}>
            {steps(i).map(({ m, from }, k) => (
              <g key={k}>
                {m.shots.map((s, n) => <polyline key={n} points={[...shotFrom(m, s, from), s.tx, s.ty].join(' ')} stroke="#ffb020" strokeWidth={i === you ? 1.6 : 1.1} strokeDasharray="3 1.6" />)}
                {m.path.length > 1 && <polyline points={m.path.join(' ')} fill="none" stroke={RUNNER[i % 5]} strokeWidth={i === you ? 2.4 : 1.4} strokeLinejoin="round" strokeLinecap="round" />}
              </g>
            ))}
            <circle cx={x} cy={y} r={i === you ? 5.4 : 4.4} fill={RUNNER[i % 5]} stroke={i === you ? '#ffd83a' : '#fff'} strokeWidth={i === you ? 1.6 : 0.8} />
            <text x={x} y={y + 2.2} textAnchor="middle" fontSize={6.2} fontWeight={800} fill="#fff">{i + 1}</text>
          </g>
        );
      })}
    </FieldThumb>
  );
}

export default function TeachAi({ layoutId, library, ours, inMatch, onDone }: { layoutId: string; library: BunkerType[]; ours: OurRun; /** Opened from a match that's still going. */ inMatch?: boolean; onDone: (ours: OurRun, go?: 'watch' | 'match') => void }) {
  const [list, setList] = useState<Breakout[] | null>(null);
  const [layout, setLayout] = useState<Layout>();
  const [open, setOpen] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [{ run, spot }, setOurs] = useState(ours);
  useEffect(() => {
    if (open) return;
    void loadBreakouts(layoutId).then(setList);
    void loadLayout(layoutId).then(setLayout);
  }, [layoutId, open]);
  if (open) return <BreakoutEditor layoutId={layoutId} id={open} library={library} teach onBack={() => setOpen(null)} />;
  if (!list) return <div className="loading">Loading breakouts…</div>;

  const keep = (next: Breakout[], saved: Promise<void>) => {
    setList(next);
    return saved.then(() => setFull(false), () => setFull(true));
  };
  const turns = (id: string, ai: boolean) => keep(list.map((x) => (x.id === id ? { ...x, ai } : x)), saveInTurns(layoutId, id, ai));
  const add = async () => {
    const now = await loadBreakouts(layoutId); // the last change in the one just closed may have landed since
    const b: Breakout = { id: newId(), layoutId, name: `Breakout ${now.length + 1}`, slots: Array.from({ length: 5 }, (_, i) => ({ label: `P${i + 1}`, steps: [] })), updatedAt: Date.now() };
    await keep([...now, b], saveBreakouts(layoutId, [...now, b]));
    setOpen(b.id);
  };
  const drawn = list.filter((b) => b.slots.some((s) => s.steps.length));
  const mixed = drawn.filter(inTurns).length;
  const picked = drawn.find((b) => b.id === run);
  const played = picked && forPlay(picked, layout);
  const you = (i: number) => setOurs({ run, spot: i });
  const done = (go?: 'watch' | 'match') => onDone({ run: picked?.id, spot }, go);
  return (
    <div className="teach-ai">
      <header>
        <div>
          <h1>Breakouts</h1>
          <p className="muted">{layout?.name}</p>
        </div>
        <button className="btn" onClick={() => done()}>Done</button>
      </header>
      {full && <p className="bad" role="alert">This device is out of room, so that didn’t save.</p>}
      <div className="tb">
        <section>
          <h2>Our team runs: {picked ? nameOf(picked) : 'Random'}</h2>
          {played ? (
            <>
              <Picture layout={layout} b={played} you={spot} onPick={you} />
              <div className="tb-you" role="group" aria-label="Your position">
                {played.slots.map((s, i) => (
                  <QuickButton key={i} className={'btn' + (i === spot ? ' on' : '')} aria-pressed={i === spot} onTap={() => you(i)}>
                    <b>{i + 1}</b>
                    <small>{i === spot ? 'You' : s.label}</small>
                  </QuickButton>
                ))}
              </div>
            </>
          ) : (
            <p className="muted">{mixed ? 'A different one each point, and no repeats until they’ve all had a turn.' : 'Nothing drawn yet, so bots choose their own runs and lanes.'}</p>
          )}
        </section>
        <section>
          <button className={'btn tb-rand' + (picked ? '' : ' on')} aria-pressed={!picked} onClick={() => setOurs({ spot })}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M3 7h3.5c6 0 5 10 11 10H21M3 17h3.5c2.2 0 3.5-1.3 4.5-3M13 10c1-1.7 2.3-3 4.5-3H21M18 4l3 3-3 3M18 14l3 3-3 3" /></svg>
            Random
          </button>
          <ul className="bo-grid">
            {[...drawn, ...list.filter((b) => !drawn.includes(b))].map((b) => (
              <li key={b.id}>
                <button className={'bo-card' + (b === picked ? ' on' : '')} aria-current={b === picked} onClick={() => (drawn.includes(b) ? setOurs({ run: b.id, spot }) : setOpen(b.id))}>
                  <FieldThumb id={layoutId} layout={layout} tone="day" view={[0, 0, 80, 120]} className="bo-pic">
                    <BreakoutLines b={b} />
                  </FieldThumb>
                  <span>{nameOf(b)}</span>
                  {!isUprising(breakoutTeam(b)) && <small className="muted">{breakoutTeam(b)}</small>}
                </button>
                <div className="tb-row">
                  <label><input type="checkbox" checked={inTurns(b)} onChange={(e) => void turns(b.id, e.target.checked)} /> In Random</label>
                  <button className="btn" onClick={() => setOpen(b.id)}>Edit</button>
                </div>
              </li>
            ))}
          </ul>
          <button className="btn teach-new" onClick={() => void add()}>New breakout</button>
        </section>
      </div>
      {!inMatch && (
        <footer>
          <QuickButton className="btn" disabled={!drawn.length} onTap={() => done('watch')}>Watch a point</QuickButton>
          <QuickButton className="btn primary" onTap={() => done('match')}>Play a match</QuickButton>
        </footer>
      )}
    </div>
  );
}
