import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LOGISTICS } from '../lib/logistics';
import { loadLines, tickerState, type Line } from '../lib/ticker';
import { AppPage } from './LogisticsRow';

const SPEED = 70; // points a second, slow enough to read

/**
 * The team's newest Discord messages, sliding across the bottom of Home (Goldy, Dec 23: "like an rss feed across the
 * bottom of the home page"). Tap it for the Messages page. Only for people signed in to Logistics on this device.
 */
export default function MessageTicker() {
  const [lines, setLines] = useState<Line[] | null>(tickerState() === 'on' && navigator.onLine ? [] : null);
  const [open, setOpen] = useState(false);
  const track = useRef<HTMLSpanElement>(null);

  const load = useCallback(async () => {
    const got = await loadLines(LOGISTICS + 'api/messages');
    // No answer: keep what is showing, or give the empty strip's room back.
    setLines((old) => (got === undefined ? (old?.length ? old : null) : JSON.stringify(got) === JSON.stringify(old) ? old : got));
  }, []);
  useEffect(() => {
    if (open) return;
    const ask = () => {
      if (!document.hidden && tickerState()) void load();
    };
    ask();
    const every = setInterval(ask, 60_000);
    document.addEventListener('visibilitychange', ask);
    window.addEventListener('online', ask);
    return () => {
      clearInterval(every);
      document.removeEventListener('visibilitychange', ask);
      window.removeEventListener('online', ask);
    };
  }, [load, open]);
  // The same speed however long the messages are.
  useLayoutEffect(() => {
    if (track.current) track.current.style.animationDuration = track.current.scrollWidth / 2 / SPEED + 's';
  }, [lines]);

  const run = (again: boolean) => (
    <span className="ticker-run" aria-hidden={again}>
      {lines?.map((l) => (
        <span key={l.id}>
          <b>{l.name}</b> {l.text}
        </span>
      ))}
    </span>
  );
  return (
    <>
      {lines && (
        <button className="ticker" onClick={() => setOpen(true)} aria-label="Team messages">
          {lines.length > 0 && (
            <span className="ticker-track" ref={track} key={lines[0].id}>
              {run(false)}
              {run(true)}
            </span>
          )}
        </button>
      )}
      {open && <AppPage name="Messages" src={LOGISTICS + '#messages'} back="Home" onClose={() => setOpen(false)} />}
    </>
  );
}
