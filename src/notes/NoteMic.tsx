import { useEffect, useRef, useState } from 'react';
import { Ic } from '../lib/lineIcons';
import { wouldLose } from '../lib/wouldLose';
import { loadVoice, voiceOnPhone, voiceSizeMb } from '../track/listen';
import { asText, record } from '../track/record';
import { addWriting } from './box';
import { addWords, type Draft } from './save';
import { keepTalk, wordsIn } from './talk';

type State = 'off' | 'starting' | 'on' | 'listening' | 'getting';
/** A new version of Dodgy waits until what's being said is kept. */
const talking = (on: boolean) => wouldLose('unsaved talking', on);

/**
 * Talk instead of typing, with Scout's offline voice: tap, talk, tap again. The words land in the note to be fixed or
 * kept. Voice is one big download, so it asks first, before anything is said and lost.
 */
export default function NoteMic({ names, note, onWords }: { names: string[]; /** As it is now. */ note: () => Draft; /** Says whether they're saved. */ onWords: (text: string) => Promise<boolean> | undefined }) {
  const [state, setState] = useState<State>('off');
  const [ask, setAsk] = useState<number>();
  const [msg, setMsg] = useState('');
  const [pct, setPct] = useState(0);
  const run = useRef<{ stop: () => Promise<Blob> } | null>(null);
  const gone = useRef(false);
  const now = useRef({ names, note, onWords });
  now.current = { names, note, onWords };

  const stop = async () => {
    const r = run.current;
    if (!r) return;
    run.current = null;
    const { names, note } = now.current;
    let kept: Awaited<ReturnType<typeof keepTalk>> | undefined;
    addWriting(1);
    try {
      const sound = await r.stop();
      // On the device before it says so: from then on, closing Dodgy loses nothing.
      if (sound.size) kept = await keepTalk({ ...note(), names, audio: await asText(sound) });
      talking(false);
      setState('listening');
      const said = sound.size ? await wordsIn(sound, names) : '';
      if (!said) {
        setMsg('No words heard. Try again.');
        void kept?.written();
      } else {
        const withWords = () => addWords(note().note.text, said);
        // Again, if more is typed meanwhile.
        for (let text = ''; text !== withWords(); ) await kept?.landing((text = withWords()));
        if (gone.current) await kept?.add(said, note());
        else void now.current.onWords(said)?.then((ok) => (ok ? kept?.written() : undefined));
      }
    } catch {
      talking(false);
      setMsg('Couldn’t listen. Type it instead.');
      // With the box closed nobody reads that, so the next start tries again.
      if (!gone.current) void kept?.written();
    }
    addWriting(-1);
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
      talking(true);
      setState('on');
      // Gets ready while you talk.
      void loadVoice().catch(() => {});
    } catch {
      setState('off');
      setMsg('The mic is blocked. Allow the microphone for Dodgy in Settings, or type it.');
    }
  };
  // The box closed, or Dodgy put away, while talking: what was said still goes in the note.
  useEffect(() => {
    gone.current = false;
    const away = () => document.visibilityState === 'hidden' && void stop();
    document.addEventListener('visibilitychange', away);
    return () => {
      document.removeEventListener('visibilitychange', away);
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
