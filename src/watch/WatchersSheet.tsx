// Watchers in the stands (Plan B step 8), the coach's side: each game gets its own watcher link and QR code, and the
// whole schedule gets one link to text. Loads only when opened.
import { useEffect, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { loadLayout } from '../lib/store';
import type { Tournament } from '../track/types';
import { packEvent, watchEvent, watchUrl, type Scope } from './link';
import Qr from './Qr';
import { Ic } from '../lib/lineIcons';

export default function WatchersSheet({ tour, onClose }: { tour: Tournament; onClose: () => void }) {
  const [scope, setScope] = useState<Scope | null>(null);
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState('');
  const ours = tour.teams.find((t) => t.ours)?.id;
  const name = (id: string) => tour.teams.find((t) => t.id === id)?.name ?? '?';
  // Games still to play come first; played ones can still be scouted from video.
  const games = (tour.games ?? []).map((g, i) => ({ g, i })).sort((x, y) => Number(!x.g.upcoming) - Number(!y.g.upcoming));
  useEffect(() => {
    if (!scope) return setUrl('');
    let gone = false;
    void (async () => {
      const layout = tour.layoutId ? await loadLayout(tour.layoutId) : undefined;
      const p = await packEvent(watchEvent(tour, scope, layout));
      if (!gone) setUrl(watchUrl(new URL('./', location.href).href, p));
    })();
    return () => { gone = true; };
  }, [scope, tour]);
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Dodgy: scout a game', url });
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    await navigator.clipboard?.writeText(url);
    setMsg('Link copied. Paste it in a text.');
  };
  const label = scope === 'full' ? 'Every game, with rosters' : scope === 'schedule' ? 'Every game, schedule only' : scope ? `${name(tour.games![scope.game].a)} vs ${name(tour.games![scope.game].b)}` : '';

  return (
    <Sheet title="Watchers in the stands" onClose={onClose}>
      {!scope ? (
        <>
          <p className="muted">Fans scan a game’s QR code (or open a link you text them) and scout it for us on their phone. They only get the schedule, team names, jersey numbers with short names, and the field with public bunker names. Our codes never go out. Pick the public names in Plan: open its menu, and tap the + beside Labels.</p>
          <p className="muted small">Changed a public name? Share the link again.</p>
          <div className="row gap wrap">
            <button className="btn" onClick={() => setScope('full')}>Link for every game</button>
            <button className="btn" onClick={() => setScope('schedule')}>Schedule only</button>
          </div>
          <div className="ev-kicker">One game</div>
          <ul className="wq-games">
            {games.map(({ g, i }) => (
              <li key={i}>
                <button onClick={() => setScope({ game: i })}>
                  <b>{name(g.a)} vs {name(g.b)}</b>
                  <span className="muted small">{[g.day, g.time, g.field, g.round].filter(Boolean).join(' · ')}{g.a === ours || g.b === ours ? ' · our game' : ''}{g.upcoming ? '' : ' · played'}</span>
                </button>
              </li>
            ))}
            {!games.length && <li className="muted">No schedule yet. Add it in Rosters › Schedule.</li>}
          </ul>
        </>
      ) : (
        <>
          <button className="btn" onClick={() => { setScope(null); setMsg(''); }}>‹ All games</button>
          <h3>{label}</h3>
          {url && (url.length <= 1800 ? <Qr text={url} label="QR code for the watcher link" /> : <p className="muted">This link is too long for a QR code. Text it instead.</p>)}
          <p className="muted small">{url.length} characters{scope === 'full' ? '. Too long for an easy QR code, so this one goes by text.' : ''}</p>
          <div className="sheet-actions">
            {url && <a className="btn" href={url} target="_blank" rel="noopener">Try it</a>}
            <button className="btn primary" disabled={!url} onClick={() => void share()}><Ic n="share" /> Share link</button>
          </div>
          {msg && <p className="small">{msg}</p>}
        </>
      )}
    </Sheet>
  );
}
