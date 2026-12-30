import { useRef, useState } from 'react';
import type { GameNote } from './gameNotes';
import { record } from './record';
import { Ic } from '../lib/lineIcons';

type Where = Pick<GameNote, 'matchId' | 'pointId' | 'phase' | 'beat' | 'who'>;

/**
 * Hold to talk: while held, the mic records a clip (works offline). Let go and the clip is saved on the game's
 * timeline straight away, with everything about it: also that its calls wait to be checked, so they're still offered
 * when Dodgy closes right after. Then onSaved gets the sound so the phone can listen for calls.
 * It has its own state, so the tap buttons never wait on it.
 */
export default function HoldToTalk({
  where,
  general,
  sel,
  onSaved,
  onError,
  label = 'Hold to talk',
  className = '',
}: {
  where: () => Where;
  /** It's about the whole point or game, not a call as it happens. */
  general?: GameNote['general'];
  /** The player picked while talking, for a call that names no one. */
  sel: string | null;
  onSaved: (n: GameNote, sound: Blob) => void;
  onError: (msg: string) => void;
  label?: string;
  className?: string;
}) {
  const [on, setOn] = useState(false);
  const run = useRef<{ stop: () => void } | null>(null);

  const start = async () => {
    if (run.current) return;
    const at = Date.now();
    const spot = where();
    let stopped = false;
    run.current = { stop: () => (stopped = true) };
    setOn(true);
    let rec: Awaited<ReturnType<typeof record>>;
    try {
      rec = await record();
    } catch {
      run.current = null;
      setOn(false);
      onError('The mic is blocked. Allow the microphone for Dodgy in Settings, then try again.');
      return;
    }

    const finish = async () => {
      const ms = Date.now() - at;
      const blob = await rec.stop();
      run.current = null;
      setOn(false);
      if (ms < 300) return; // a brush of the button
      if (!blob.size) return onError('Nothing was recorded. Try again.');
      const audio = await new Promise<string>((done) => {
        const r = new FileReader();
        r.onload = () => done(String(r.result));
        r.readAsDataURL(blob);
      });
      const { addNote } = await import('./gameNotesStore');
      onSaved(await addNote({ kind: 'clip', ...spot, general, check: { sel: sel ?? undefined }, at, ms, mime: blob.type, bytes: blob.size }, audio), blob);
    };
    if (stopped) void finish();
    else run.current = { stop: () => void finish() };
  };
  const stop = () => run.current?.stop();

  return (
    <button
      className={'btn talk' + (on ? ' on' : '') + (className ? ' ' + className : '')}
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        void start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      {on ? <Ic n="dot" /> : <Ic n="mic" />}
      <span className="talk-words">{on ? ' Recording' : ' ' + label}</span>
    </button>
  );
}
