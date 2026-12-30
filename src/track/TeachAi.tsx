import { useEffect, useState } from 'react';
import { loadLayout, newId } from '../lib/store';
import type { BunkerType, Layout } from '../lib/types';
import FieldThumb from '../sandbox/FieldThumb';
import BreakoutEditor from './BreakoutEditor';
import { BreakoutLines } from './BreakoutLines';
import QuickButton from './QuickButton';
import { isPlanBreakout, loadBreakouts, saveBreakouts, saveOften } from './store';
import { breakoutTeam } from './logic';
import type { Breakout } from './types';
import './track.css';

// Teach the AI: which of a layout's breakouts Play's computer players run, and how often (Goldy, Dec 29: "they should be
// able to plan it just like breakouts", "the controls should be the same", "because ai should follow those breakouts").
// They're the same saved breakouts as Scout's and Plan's, drawn in the same screen.

export const OFTEN = ['Sometimes', 'Often', 'Most of the time'];

export default function TeachAi({ layoutId, library, onDone, onPlay, note }: { layoutId: string; library: BunkerType[]; onDone?: () => void; /** Watch a point, or play a match, with these. */ onPlay: (watch: boolean) => void; /** Under the title. */ note?: React.ReactNode }) {
  const [list, setList] = useState<Breakout[] | null>(null);
  const [layout, setLayout] = useState<Layout>();
  const [open, setOpen] = useState<string | null>(null);
  const [full, setFull] = useState(false);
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
  const often = (id: string, ai: Breakout['ai']) => keep(list.map((x) => (x.id === id ? { ...x, ai } : x)), saveOften(layoutId, id, ai));
  const add = async () => {
    const now = await loadBreakouts(layoutId); // the last change in the one just closed may have landed since
    const b: Breakout = { id: newId(), layoutId, name: `Breakout ${now.length + 1}`, slots: Array.from({ length: 5 }, (_, i) => ({ label: `P${i + 1}`, steps: [] })), ai: 1, updatedAt: Date.now() };
    await keep([...now, b], saveBreakouts(layoutId, [...now, b]));
    setOpen(b.id);
  };
  const used = list.filter((b) => b.ai !== undefined).length;
  return (
    <div className="teach-ai">
      <header>
        <div>
          <h1>Teach the AI</h1>
          <p className="muted">{layout?.name}</p>
        </div>
        {onDone && <button className="btn" onClick={onDone}>Done</button>}
      </header>
      {full && <p className="bad" role="alert">This device is out of room, so that didn’t save.</p>}
      {note}
      <button className="btn primary teach-new" onClick={() => void add()}>New breakout</button>
      <ul className="bo-grid">
        {[...list].sort((p, q) => (q.ai ?? -1) - (p.ai ?? -1)).map((b) => (
          <li key={b.id}>
            <button className={'bo-card' + (b.ai === undefined ? ' off' : '')} onClick={() => setOpen(b.id)}>
              <FieldThumb id={layoutId} layout={layout} tone="day" view={[0, 0, 80, 120]} className="bo-pic">
                <BreakoutLines b={b} />
              </FieldThumb>
              <span>{isPlanBreakout(b) ? 'From Plan' : b.name}</span>
              {b.team && <small className="muted">{breakoutTeam(b)}</small>}
            </button>
            <select className="text-input" value={b.ai ?? ''} aria-label={`How often they run ${b.name}`} onChange={(e) => void often(b.id, e.target.value === '' ? undefined : (Number(e.target.value) as 0 | 1 | 2))}>
              <option value="">Never</option>
              {OFTEN.map((n, i) => <option key={n} value={i}>{n}</option>)}
            </select>
          </li>
        ))}
      </ul>
      <footer>
        <QuickButton className="btn" disabled={!used} onTap={() => onPlay(true)}>Watch a point</QuickButton>
        <QuickButton className="btn primary" onTap={() => onPlay(false)}>Play a match</QuickButton>
      </footer>
    </div>
  );
}
