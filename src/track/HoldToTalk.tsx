import { useRef, useState } from 'react';
import { SPEECH_BPS, pickMime, type GameNote } from './gameNotes';
import { makeRecognizer } from './voice';

type Where = Pick<GameNote, 'matchId' | 'pointId' | 'phase' | 'beat' | 'who'>;

/**
 * Hold to talk (Plan B step 3a): while held, the mic records a clip (works offline), and Safari's or Chrome's free
 * speech writes the words down when there's signal. Let go and both are saved on the game's timeline. It has its own
 * state, so the tap buttons never wait on it.
 */
export default function HoldToTalk({ where, onSaved, onError, label = 'Hold to talk' }: { where: () => Where; onSaved: (n: GameNote) => void; onError: (msg: string) => void; label?: string }) {
  const [on, setOn] = useState(false);
  const run = useRef<{ stop: () => void } | null>(null);

  const start = async () => {
    if (run.current) return;
    const at = Date.now();
    const spot = where();
    const words: string[] = [];
    let interim = '';
    let rec: MediaRecorder | null = null;
    let stream: MediaStream | null = null;
    const chunks: Blob[] = [];
    let stopped = false;
    // Words first: speech needs signal, and starts even if recording can't.
    const speech = navigator.onLine ? makeRecognizer() : null;
    if (speech) {
      speech.onresult = (e) => {
        interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0]?.transcript.trim();
          if (!t) continue;
          if (e.results[i].isFinal) words.push(t);
          else interim = t;
        }
      };
      speech.onerror = () => {};
      try {
        speech.start();
      } catch {
        /* a phone that can't do both at once still keeps the clip */
      }
    }
    run.current = { stop: () => (stopped = true) };
    setOn(true);
    const mime = typeof MediaRecorder !== 'undefined' ? pickMime((m) => MediaRecorder.isTypeSupported(m)) : undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      rec = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: SPEECH_BPS });
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.start();
    } catch {
      rec = null;
      stream?.getTracks().forEach((t) => t.stop());
      if (!speech) {
        run.current = null;
        setOn(false);
        onError('The mic is blocked. Allow the microphone for Dodgy in Settings, then try again.');
        return;
      }
    }

    const finish = async () => {
      const text = () => [...words, interim].filter(Boolean).join(' ').trim() || undefined;
      const ms = Date.now() - at;
      let audio: string | undefined;
      let bytes: number | undefined;
      if (rec) {
        await new Promise<void>((done) => {
          rec!.onstop = () => done();
          rec!.stop();
        });
        stream?.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/mp4' });
        bytes = blob.size;
        if (blob.size) audio = await new Promise<string>((done) => {
          const r = new FileReader();
          r.onload = () => done(String(r.result));
          r.readAsDataURL(blob);
        });
      }
      // Give speech a moment to send its last words.
      if (speech) {
        await new Promise<void>((done) => {
          const t = window.setTimeout(done, 700);
          speech.onend = () => (window.clearTimeout(t), done());
          try {
            speech.stop();
          } catch {
            done();
          }
        });
      }
      run.current = null;
      setOn(false);
      const words0 = text();
      if (!audio && !words0) return;
      if (ms < 300 && !words0) return; // a brush of the button
      const { addNote } = await import('./gameNotesStore');
      onSaved(await addNote({ kind: audio ? 'clip' : 'text', ...spot, at, ms, mime: audio ? rec?.mimeType || mime : undefined, bytes: audio ? bytes : undefined, text: words0 }, audio));
    };
    if (stopped) void finish();
    else run.current = { stop: () => void finish() };
  };
  const stop = () => run.current?.stop();

  return (
    <button
      className={'btn talk' + (on ? ' on' : '')}
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        void start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      {on ? '●' : '🎙'}
      <span className="talk-words">{on ? ' Talking' : ' ' + label}</span>
    </button>
  );
}
