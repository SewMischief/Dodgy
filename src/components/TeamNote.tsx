import { useEffect, useRef, useState } from 'react';
import { loadSettings } from '../lib/store';
import { sendNote } from '../lib/teamNotes';
import { RELEASE } from '../lib/version';
import { record } from '../track/record';
import { MenuPage } from './Sheet';

const MAX_SECS = 120;
const NAME = 'team-note-name'; // the last name typed here, for people with no name in their profile
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

type Mic = 'off' | 'starting' | 'on';

/** Dodgy menu › Suggest or report (Goldy, Dec 25): say or type a change or a problem, and it goes straight to Goldy. */
export default function TeamNote({ page, onClose }: { page: string; onClose: () => void }) {
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [mic, setMic] = useState<Mic>('off');
  const [secs, setSecs] = useState(0);
  const [sound, setSound] = useState<Blob>();
  const [state, setState] = useState<'open' | 'sending' | 'sent' | 'waiting'>('open');
  const [err, setErr] = useState('');
  const run = useRef<{ stop: () => Promise<Blob> } | null>(null);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    void loadSettings().then((s) => setName((n) => n || s.myName?.trim() || (localStorage.getItem(NAME) ?? ''))).catch(() => {});
    return () => {
      gone.current = true;
      void run.current?.stop(); // closed while recording: the mic goes off
    };
  }, []);

  const start = async () => {
    setErr('');
    setMic('starting');
    try {
      const r = await record();
      if (gone.current) return void r.stop();
      run.current = r;
      setSecs(0);
      setMic('on');
    } catch {
      setMic('off');
      setErr('The mic is blocked. Allow the microphone for Dodgy in Settings, or type it instead.');
    }
  };
  const stop = async () => {
    const r = run.current;
    if (!r) return;
    run.current = null;
    const blob = await r.stop();
    setMic('off');
    if (blob.size) setSound(blob);
    else setErr('Nothing was recorded. Try again.');
  };
  useEffect(() => {
    if (mic !== 'on') return;
    const from = Date.now();
    const t = setInterval(() => {
      const s = Math.floor((Date.now() - from) / 1000);
      setSecs(Math.min(s, MAX_SECS));
      if (s >= MAX_SECS) void stop();
    }, 250);
    return () => clearInterval(t);
  }, [mic]);

  const send = async () => {
    setErr('');
    setState('sending');
    try {
      localStorage.setItem(NAME, name.trim());
      const about = `${page}, Dodgy ${RELEASE}\n${navigator.userAgent}`;
      setState((await sendNote({ text: text.trim(), name: name.trim(), about, sound })) ? 'sent' : 'waiting');
    } catch {
      setState('open');
      setErr("That didn't save. Try again.");
    }
  };

  if (state === 'sent' || state === 'waiting') {
    return (
      <MenuPage title="Suggest or report" onClose={onClose}>
        <div className="team-note" role="status">
          <h2>{state === 'sent' ? 'Sent to Goldy' : 'Saved'}</h2>
          {state === 'waiting' && <p>It couldn’t send yet. Dodgy keeps it on this device, and tries again when you open Dodgy with signal.</p>}
          <button className="btn primary" onClick={onClose}>Done</button>
        </div>
      </MenuPage>
    );
  }
  return (
    <MenuPage title="Suggest or report" onClose={onClose}>
      <form
        className="team-note"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <h2>Suggest or report</h2>
        {sound ? (
          <div className="team-note-clip">
            <span>Recorded {clock(secs)}</span>
            <button type="button" className="link-btn" onClick={() => setSound(undefined)}>Remove</button>
          </div>
        ) : (
          <button type="button" className={'btn talk' + (mic === 'on' ? ' on' : '')} disabled={mic === 'starting'} onClick={() => void (mic === 'on' ? stop() : start())}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {mic === 'on' ? <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" /> : <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>}
            </svg>
            {mic === 'on' ? `Stop ${clock(secs)}` : 'Tap to talk'}
          </button>
        )}
        <textarea className="text-input" rows={4} maxLength={4000} aria-label="Your note" placeholder="Or type it: what should change, or what went wrong?" value={text} onChange={(e) => setText(e.target.value)} />
        <input className="text-input" maxLength={40} aria-label="Your name" autoComplete="name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary" disabled={state === 'sending' || mic !== 'off' || !(sound || text.trim())}>{state === 'sending' ? 'Sending' : 'Send to Goldy'}</button>
      </form>
    </MenuPage>
  );
}
