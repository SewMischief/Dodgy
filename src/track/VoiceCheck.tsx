import { useEffect, useMemo, useState } from 'react';
import { Sheet } from '../components/Sheet';
import type { GameNote } from './gameNotes';
import type { Plan } from './voicePlan';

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
}: {
  talk: Talk;
  sizeMb: number;
  plan: (lines: string[]) => Plan;
  onGetModel: () => void;
  onAdd: (lines: string[], picked: string[]) => void;
  onKeep: (lines: string[]) => void;
  onClose: () => void;
  pointLabel: string;
}) {
  const [lines, setLines] = useState<string[]>(talk.lines ?? []);
  const [off, setOff] = useState<Set<number>>(new Set());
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
  const picked = lines.filter((_, i) => shown.rows[i]?.status === 'add' && !off.has(i));
  const title = talk.mode === 'retell' ? `Your telling of ${pointLabel}` : `Calls heard · ${pointLabel}`;

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="vc">
        {audio && <audio className="vc-audio" controls src={audio} preload="none" />}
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
                const on = r?.status === 'add' && !off.has(i);
                return (
                  <li key={i} className={'vc-row ' + (r?.status ?? 'skip')}>
                    {r?.status === 'add' ? (
                      <label className="vc-call">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() =>
                            setOff((s) => {
                              const n = new Set(s);
                              if (n.has(i)) n.delete(i);
                              else n.add(i);
                              return n;
                            })
                          }
                        />
                        <span className="vc-label">{r.label}</span>
                      </label>
                    ) : r?.status === 'already' ? (
                      <span className="vc-call">
                        <span className="vc-tick">✓</span>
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
                      onChange={(e) => setLines((ls) => ls.map((l, j) => (j === i ? e.target.value : l)))}
                    />
                  </li>
                );
              })}
            </ol>
            <p className="muted small">Fix any words above and the call updates. Plain text and the recording stay with the point.</p>
          </>
        )}
        <div className="vc-actions">
          {talk.state === 'heard' && picked.length > 0 && (
            <button className="btn primary" onClick={() => onAdd(lines, picked)}>
              Add {picked.length} {picked.length === 1 ? 'call' : 'calls'}
            </button>
          )}
          {talk.state === 'getting' || talk.state === 'listening' ? (
            <button className="btn" onClick={onClose}>
              Hide (keeps going)
            </button>
          ) : (
            <button className="btn" onClick={() => onKeep(lines)}>
              {talk.state === 'heard' && picked.length ? 'Just keep as a note' : talk.state === 'need-model' ? 'Not now' : 'Done'}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
