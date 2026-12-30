import { useEffect, useMemo, useState } from 'react';
import { Sheet } from '../components/Sheet';
import type { GameNote } from './gameNotes';
import { startsOn, type PlanRow } from './voicePlan';
import { Ic } from '../lib/lineIcons';

export interface Talk {
  note: GameNote;
  /** live: calls made during the point. retell: telling what happened, after (adds detail, never wipes). */
  mode: 'live' | 'retell';
  state: 'need-model' | 'getting' | 'listening' | 'heard' | 'failed';
  progress?: [number, number];
  /** What the phone heard, split into calls. */
  lines?: string[];
  /** Seconds the phone took to listen. */
  secs?: number;
  error?: string;
  /** The player selected while talking, for a call that names no one. */
  selKey?: string;
  /** General notes for the whole point or game: plain words are the note, and spoken fixes are offered. */
  general?: 'point' | 'match';
}

/**
 * Check what was heard before anything is saved (Goldy: it never guesses). Calls it understood are ticked; anything
 * else stays plain text with the reason, and fixing the words turns it into a call. The recording stays either way.
 */
export default function VoiceCheck({
  talk,
  sizeMb,
  plan,
  onGetModel,
  onAdd,
  onKeep,
  onClose,
  pointLabel,
  tip,
}: {
  talk: Talk;
  sizeMb: number;
  plan: (lines: string[]) => { rows: PlanRow[] };
  onGetModel: () => void;
  onAdd: (lines: string[], picked: string[]) => void;
  onKeep: (lines: string[]) => void;
  onClose: () => void;
  pointLabel: string;
  /** What a line without a call becomes here, when that isn't plain. */
  tip?: string;
}) {
  const [lines, setLines] = useState<string[]>(talk.lines ?? []);
  // Calls start ticked; changes to saved data, and anything it isn't sure of, start unticked (the person opts in).
  // What the person switched, by line. Changing a line's words takes back an "on", never an "off".
  const [chose, setChose] = useState<Map<number, boolean>>(new Map());
  const [audio, setAudio] = useState<string | undefined>();
  useEffect(() => setLines(talk.lines ?? []), [talk.lines]);
  useEffect(() => {
    let live = true;
    void import('./gameNotesStore').then((s) => s.clipAudio(talk.note.id)).then((a) => live && setAudio(a));
    return () => {
      live = false;
    };
  }, [talk.note.id]);
  const shown = useMemo(() => plan(lines), [plan, lines]);
  const isOn = (i: number): boolean => {
    const r = shown.rows[i];
    if (r?.needs !== undefined && !isOn(r.needs)) return false;
    return chose.get(i) ?? startsOn(r);
  };
  const picked = lines.filter((_, i) => (shown.rows[i]?.status === 'add' || shown.rows[i]?.status === 'fix') && isOn(i));
  const fixes = lines.filter((_, i) => shown.rows[i]?.status === 'fix' && isOn(i)).length;
  const title = talk.general === 'match' ? 'Notes on the whole game' : talk.mode === 'retell' ? `Notes on ${pointLabel}` : `Calls heard · ${pointLabel}`;

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="vc">
        {audio && <audio className="vc-audio" controls src={audio} preload="none" />}
        {tip && talk.state === 'heard' && <p className="muted small">{tip}</p>}
        {talk.state === 'need-model' && (
          <div className="vc-get">
            <p>
              Your recording is saved. To turn it into calls, the phone needs its listening model once: <b>{sizeMb} MB</b>. After that it works with no
              signal.
            </p>
            <button className="btn primary" onClick={onGetModel}>
              Get it now
            </button>
            <p className="muted small">Wi-Fi is best. Not now keeps the recording as a voice note.</p>
          </div>
        )}
        {talk.state === 'getting' && (
          <p className="vc-wait">
            Getting the listening model: {Math.round((talk.progress?.[0] ?? 0) / 1e6)} of {Math.round((talk.progress?.[1] ?? sizeMb * 1e6) / 1e6)} MB
            <progress max={talk.progress?.[1] ?? 1} value={talk.progress?.[0] ?? 0} />
          </p>
        )}
        {talk.state === 'listening' && <p className="vc-wait">Listening to your recording…</p>}
        {talk.state === 'failed' && <p className="vc-wait">Couldn’t listen to it ({talk.error}). The recording is kept as a voice note.</p>}
        {talk.state === 'heard' && !lines.length && <p className="vc-wait">No words heard. The recording is kept as a voice note.</p>}
        {talk.state === 'heard' && lines.length > 0 && (
          <>
            <ol className="vc-list">
              {lines.map((line, i) => {
                const r = shown.rows[i];
                const on = isOn(i);
                return (
                  <li key={i} className={'vc-row ' + (r?.status ?? 'skip')}>
                    {r?.status === 'add' || r?.status === 'fix' ? (
                      <label className="vc-call">
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={r.needs !== undefined && !isOn(r.needs)}
                          onChange={() => setChose((c) => new Map(c).set(i, !on))}
                        />
                        <span className="vc-label">
                          {r.label}
                          {(r.near || r.maybe) && (
                            <span className="muted small">
                              {' '}· {[r.near && `heard “${r.near.join('”, “')}”`, r.maybe].filter(Boolean).join(', ')}. Turn it on if that’s right
                            </span>
                          )}
                        </span>
                      </label>
                    ) : r?.status === 'note' ? (
                      <span className="vc-call">
                        <span className="vc-tick"><Ic n="note" /></span>
                        <span className="vc-label muted">Note</span>
                      </span>
                    ) : r?.status === 'already' ? (
                      <span className="vc-call">
                        <span className="vc-tick"><Ic n="check" /></span>
                        <span className="vc-label">
                          {r.label} <span className="muted small">· already in</span>
                        </span>
                      </span>
                    ) : (
                      <span className="vc-call">
                        <span className="vc-tick">?</span>
                        <span className="vc-label muted">{r?.why ?? 'Not understood'}</span>
                      </span>
                    )}
                    <input
                      className="vc-said"
                      value={line}
                      aria-label="What was said (fix it here)"
                      onChange={(e) => {
                        const words = e.target.value;
                        setLines((ls) => ls.map((l, j) => (j === i ? words : l)));
                        setChose((c) => new Map([...c].filter(([j, on]) => j !== i || !on)));
                      }}
                    />
                  </li>
                );
              })}
            </ol>
            <p className="muted small">
              Fix any words above and the call updates. A change to something already saved, or anything it isn’t sure of, stays off until you turn it on. All the words{talk.note.kind === 'clip' ? ' and the recording' : ''} stay
              with the {talk.general === 'match' ? 'game' : 'point'}.
            </p>
          </>
        )}
        <div className="vc-actions">
          {talk.state === 'heard' && picked.length > 0 && (
            <button className="btn primary" onClick={() => onAdd(lines, picked)}>
              {picked.length - fixes > 0 && `Add ${picked.length - fixes}`}
              {picked.length - fixes > 0 && fixes > 0 && ' · '}
              {fixes > 0 && `Change ${fixes}`}
            </button>
          )}
          {talk.state === 'getting' || talk.state === 'listening' ? (
            <button className="btn" onClick={onClose}>
              Hide (keeps going)
            </button>
          ) : (
            <button className="btn" onClick={() => onKeep(lines)}>
              {talk.state === 'heard' && picked.length ? 'Just keep the words' : talk.state === 'need-model' ? 'Not now' : 'Done'}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
