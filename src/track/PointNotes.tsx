import { useEffect, useState } from 'react';
import { notesFor, type GameNote } from './gameNotes';
import { Ic } from '../lib/lineIcons';

const PHASE = ['Breakout', 'Midgame', 'Close out'];
const secs = (ms?: number) => (ms ? `${Math.max(1, Math.round(ms / 1000))} s` : '');

/**
 * Review: a point's talk and notes next to its taps (Plan B step 3a). A clip made without signal has no words;
 * type them here (the keyboard's mic key works offline). Keep pins a clip through any cleanup.
 */
export default function PointNotes({ matchId, pointId }: { matchId: string; pointId?: string }) {
  const [notes, setNotes] = useState<GameNote[] | null>(null);
  const [audio, setAudio] = useState<Record<string, string>>({});
  const store = () => import('./gameNotesStore');
  const reload = () => void store().then((s) => s.listNotes()).then((all) => setNotes(notesFor(all, matchId, pointId)));
  useEffect(reload, [matchId, pointId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!notes?.length) return null;
  const patch = async (id: string, p: Partial<GameNote>) => {
    await (await store()).patchNote(id, p);
    reload();
  };
  const play = async (id: string) => {
    const a = await (await store()).clipAudio(id);
    if (a) setAudio((m) => ({ ...m, [id]: a }));
  };
  return (
    <ul className="point-notes" aria-label="Talk and notes">
      {notes.map((n) => (
        <li key={n.id}>
          <span className="muted small">
            <Ic n={n.kind === 'clip' ? 'mic' : 'note'} /> {!n.pointId ? 'Whole game' : n.beat ? `${PHASE[n.phase] ?? ''}, moment ${n.beat}` : n.phase ? 'After the breakout' : 'Breakout'} {secs(n.ms)}
            {n.who ? ` · ${n.who}` : ''}
          </span>
          {n.text ? <span>“{n.text}”</span> : n.kind === 'clip' ? <WordsBox onSave={(text) => void patch(n.id, { text })} /> : null}
          {n.kind === 'clip' &&
            (n.cleared ? (
              <span className="muted small">Audio is in the Close out</span>
            ) : audio[n.id] ? (
              <audio controls autoPlay src={audio[n.id]} />
            ) : (
              <button className="btn" onClick={() => void play(n.id)}><Ic n="play" /> Play</button>
            ))}
          {n.kind === 'clip' && !n.cleared && (
            <button className={'btn' + (n.pinned ? ' on' : '')} aria-pressed={!!n.pinned} onClick={() => void patch(n.id, { pinned: !n.pinned || undefined })}>
              <Ic n="pin" /> {n.pinned ? 'Kept' : 'Keep'}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function WordsBox({ onSave }: { onSave: (t: string) => void }) {
  const [t, setT] = useState('');
  return (
    <span className="row gap">
      <input className="text-input slim" placeholder="Add the words (no signal then)" value={t} onChange={(e) => setT(e.target.value)} />
      <button className="btn" disabled={!t.trim()} onClick={() => onSave(t.trim())}>Save</button>
    </span>
  );
}
