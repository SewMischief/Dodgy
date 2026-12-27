import { useEffect, useRef, useState } from 'react';
import { Ic } from '../lib/lineIcons';
import { hear, loadVoice, voiceOnPhone, voiceSizeMb } from '../track/listen';
import { record } from '../track/record';

type State = 'off' | 'starting' | 'on' | 'listening' | 'getting';

/**
 * Talk instead of typing, with Scout's offline voice: tap, talk, tap again. The words land in the note to be fixed or
 * kept. Voice is one big download, so it asks first, before anything is said and lost.
 */
export default function NoteMic({ names, onWords }: { names: string[]; onWords: (text: string) => void }) {
  const [state, setState] = useState<State>('off');
  const [ask, setAsk] = useState<number>();
  const [msg, setMsg] = useState('');
  const [pct, setPct] = useState(0);
  const run = useRef<{ stop: () => Promise<Blob> } | null>(null);
  const gone = useRef(false);
  const now = useRef({ names, onWords });
  now.current = { names, onWords };

  const stop = async () => {
    const r = run.current;
    if (!r) return;
    run.current = null;
    setState('listening');
    try {
      const blob = await r.stop();
      const said = blob.size ? (await hear(blob, now.current.names)).text.trim() : '';
      if (said) now.current.onWords(said);
      else setMsg('No words heard. Try again.');
    } catch {
      setMsg('Couldn’t listen. Type it instead.');
    }
    setState('off');
  };
  const start = async () => {
    setMsg('');
    if (!(await voiceOnPhone())) return setAsk(await voiceSizeMb());
    setState('starting');
    try {
      const r = await record();
      if (gone.current) return void r.stop();
      run.current = r;
      setState('on');
      // Gets ready while you talk.
      void loadVoice().catch(() => {});
    } catch {
      setState('off');
      setMsg('The mic is blocked. Allow the microphone for Dodgy in Settings, or type it.');
    }
  };
  // Closed while talking: what was said still goes in the note.
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      void stop();
    };
  }, []);

  const download = async () => {
    setAsk(undefined);
    setState('getting');
    try {
      await loadVoice((got, total) => setPct(Math.round((got / total) * 100)));
      setMsg('Ready. Tap the mic and talk.');
    } catch {
      setMsg('Couldn’t get it. Try again with signal.');
    }
    setState('off');
  };
  const says = state === 'on' ? 'Tap to stop' : state === 'listening' ? 'Writing it down…' : state === 'getting' ? `Getting voice, ${pct}%` : msg;
  return (
    <>
      <button className={'nt-mic' + (state === 'on' ? ' on' : '')} disabled={state !== 'off' && state !== 'on'} onClick={() => void (state === 'on' ? stop() : start())} aria-label={state === 'on' ? 'Stop talking' : 'Talk instead of typing'}>
        <Ic n={state === 'on' ? 'dot' : 'mic'} />
      </button>
      {ask !== undefined ? (
        <span className="nt-say">
          Talking needs one {ask} MB download, then works with no signal.
          <button className="nt-link" onClick={() => void download()}>Get it</button>
          <button className="nt-link" onClick={() => setAsk(undefined)}>Not now</button>
        </span>
      ) : (
        says && <span className="nt-say" role="status">{says}</span>
      )}
    </>
  );
}
