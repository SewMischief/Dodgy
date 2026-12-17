// Review › Games (Plan B step 7): an event's tracked games with their scores, what's still to settle between
// staff copies, and their notes. Each game opens in Replay; "to settle" opens Stats › Combine staff logs.
import { lazy, Suspense, useEffect, useState } from 'react';
import HomeButton from '../components/HomeButton';
import { loadAllEvents } from '../events/store';
import { combineAll } from '../track/merge';
import { listMatches, loadMatches, loadTournaments } from '../track/store';
import { listNotes } from '../track/gameNotesStore';
import type { Tournament } from '../track/types';
import { gameRows, record, type GameRow } from './games';
import { combineWatch, type CombinedWatch } from '../watch/combine';
import type { WatchCopy } from '../watch/copy';

const WatchGame = lazy(() => import('./WatchGame'));

const K_TOUR = 'dodgy:review:tour';

export default function ReviewHome({ onReplay, onSettle, onStats }: { onReplay: (matchId: string) => void; onSettle: (tourId: string) => void; onStats: (tourId: string) => void }) {
  const [tours, setTours] = useState<Tournament[] | null>(null);
  const [tourId, setTourId] = useState<string | null>(null);
  const [rows, setRows] = useState<GameRow[] | null>(null);
  const [data, setData] = useState<{ combined: ReturnType<typeof combineAll>; notes: Map<string, number> } | null>(null);
  // Watchers' copies (Plan B step 8), and which watchers are left out of each game.
  const [watch, setWatch] = useState<{ copies: WatchCopy[]; dropped: Record<string, string[]> }>({ copies: [], dropped: {} });
  const [openWatch, setOpenWatch] = useState<number | null>(null);

  useEffect(() => {
    void (async () => {
      const ws = await import('../watch/store');
      const [ts, events, idx, notes, copies, dropped] = await Promise.all([loadTournaments(), loadAllEvents(), listMatches(), listNotes(), ws.listCopies(), ws.loadDropped()]);
      setWatch({ copies, dropped });
      const combined = combineAll(await loadMatches(idx.map((m) => m.id)));
      const count = new Map<string, number>();
      for (const n of notes) count.set(n.matchId, (count.get(n.matchId) ?? 0) + 1);
      const tracked = new Set([...combined.map((c) => c.match.tournamentId), ...copies.map((c) => c.ev)]);
      // Opens on the live event, else the one looked at last, else the newest with tracked games.
      const live = events.find((e) => e.status === 'live')?.tournamentId;
      const last = localStorage.getItem(K_TOUR);
      setTours(ts.filter((t) => tracked.has(t.id) || t.id === live));
      setTourId([live, last].find((id) => id && ts.some((t) => t.id === id)) ?? combined.find((c) => ts.some((t) => t.id === c.match.tournamentId))?.match.tournamentId ?? null);
      setData({ combined, notes: count });
    })();
  }, []);
  const tour = tours?.find((t) => t.id === tourId);
  useEffect(() => {
    if (tour && data) setRows(gameRows(data.combined, tour, data.notes));
  }, [tour, data]);
  const pick = (id: string) => {
    localStorage.setItem(K_TOUR, id);
    setTourId(id);
  };
  const settle = rows?.reduce((s, r) => s + r.toSettle, 0) ?? 0;
  const watched: CombinedWatch[] = tour
    ? [...new Set(watch.copies.filter((c) => c.ev === tour.id).flatMap((c) => c.games.map((g) => g.g)))]
        .map((g) => combineWatch(watch.copies.filter((c) => c.ev === tour.id), g, watch.dropped[`${tour.id}|${g}`]))
        .filter((w): w is CombinedWatch => !!w)
    : [];
  const drop = async (g: number, dev: string, out: boolean) => {
    const ws = await import('../watch/store');
    await ws.setDropped(tour!.id, g, dev, out);
    setWatch({ ...watch, dropped: await ws.loadDropped() });
  };
  const shownWatch = watched.find((w) => w.g === openWatch);

  return (
    <div className="stats-page review-home">
      <header className="topbar">
        <HomeButton />
        <h1>Games</h1>
        {tours && tours.length > 1 && (
          <select className="text-input" value={tourId ?? ''} onChange={(e) => pick(e.target.value)} aria-label="Event">
            {tours.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
      </header>
      {!tours ? null : !tour ? (
        <p className="muted pad">No tracked games yet. Track a game in Scout and it shows up here.</p>
      ) : (
        <div className="pad">
          <div className="row gap wrap rv-head">
            <h2 className="spacer">{tour.name}</h2>
            {rows?.some((r) => r.ours) && <span className="event-chip">Our record {record(rows)}</span>}
            <button className="btn" onClick={() => onStats(tour.id)}>📊 Stats</button>
          </div>
          {settle > 0 && (
            <button className="rv-settle" onClick={() => onSettle(tour.id)}>
              <b>{settle} {settle === 1 ? 'thing' : 'things'} to settle</b>
              <span className="muted small">Staff copies disagree. Pick whose log to use ›</span>
            </button>
          )}
          <ul className="rv-games">
            {rows?.map((r) => (
              <li key={r.key}>
                <button onClick={() => onReplay(r.matchId)}>
                  {r.ours ? (
                    <span className={'rv-result ' + r.result}>{r.result === 'win' ? 'W' : r.result === 'loss' ? 'L' : 'T'} {r.us}–{r.them}</span>
                  ) : (
                    <span className="rv-result">{r.us}–{r.them}</span>
                  )}
                  <b>{r.ours ? `vs ${r.opponent}` : `${r.opponent} v ${r.other}`}</b>
                  <span className="muted small">
                    {[`${r.points} points`, r.copies > 1 && `${r.copies} staff copies`, r.notes > 0 && `📝 ${r.notes}`, r.toSettle > 0 && `${r.toSettle} to settle`].filter(Boolean).join(' · ')}
                  </span>
                  <span aria-hidden>›</span>
                </button>
              </li>
            ))}
          </ul>
          {rows?.length === 0 && <p className="muted">No games tracked at this event yet.</p>}
          {watched.length > 0 && (
            <>
              <h3 className="lib-h">👀 From watchers</h3>
              <ul className="rv-games">
                {watched.map((w) => (
                  <li key={w.g}>
                    <button onClick={() => setOpenWatch(w.g)}>
                      <span className="rv-result">{w.points.length} pts</span>
                      <b>{w.teams[0]} vs {w.teams[1]}</b>
                      <span className="muted small">{[`${w.watchers.filter((x) => !x.dropped).length} of ${w.watchers.length} watchers`, w.splits > 0 && `⚖️ ${w.splits} to check`, w.jumps.length > 0 && `📝 ${w.jumps.length}`].filter(Boolean).join(' · ')}</span>
                      <span aria-hidden>›</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {shownWatch && (
            <Suspense fallback={null}>
              <WatchGame w={shownWatch} onDrop={(dev, out) => void drop(shownWatch.g, dev, out)} onClose={() => setOpenWatch(null)} />
            </Suspense>
          )}
        </div>
      )}
    </div>
  );
}
