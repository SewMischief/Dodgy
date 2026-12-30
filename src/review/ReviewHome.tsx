// Review › Games (Plan B step 7): an event's tracked games with their scores, what's still to settle between
// staff copies, and their notes, ours apart from everyone else's brackets. Each game opens in Replay, or in the combined
// game when more than one scout logged it.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import PageHead, { PagePick } from '../components/PageHead';
import { useDodgyItems } from '../components/DodgyMenu';
import { SECTION_ICON } from '../lib/sectionIcons';
import { PRACTICE_KEY } from './settle';
import { loadAllEvents } from '../events/store';
import { combineSaved } from '../track/combineSaved';
import type { Combined } from '../track/merge';
import { listMatches, loadMatches, loadTournaments } from '../track/store';
import { listNotes } from '../track/gameNotesStore';
import { withNames } from '../track/takenOff';
import type { Tournament } from '../track/types';
import { gameRows, type GameRow } from './games';
import { bracketView } from './brackets';
import JoinGames from './JoinGames';
import { pairsOf, type Pair } from './pairs';
import GamesByBracket from './GamesByBracket';
import { combineWatch, type CombinedWatch } from '../watch/combine';
import type { WatchCopy } from '../watch/copy';

const WatchGame = lazy(() => import('./WatchGame'));

const K_TOUR = 'dodgy:review:tour';

export default function ReviewHome({ onReplay, onCombined, onStats }: { onReplay: (matchId: string) => void; onCombined: (key: string) => void; onStats: (tourId: string) => void }) {
  const [tours, setTours] = useState<Tournament[] | null>(null);
  const [tourId, setTourId] = useState<string | null>(null);
  const [rows, setRows] = useState<GameRow[] | null>(null);
  const [data, setData] = useState<{ combined: Combined[]; notes: Map<string, number> } | null>(null);
  // Watchers' copies (Plan B step 8), and which watchers are left out of each game.
  const [watch, setWatch] = useState<{ copies: WatchCopy[]; dropped: Record<string, string[]> }>({ copies: [], dropped: {} });
  const [openWatch, setOpenWatch] = useState<number | null>(null);

  /** Two games with the same two teams: the ones being asked about, or 'pick' to choose them. */
  const [join, setJoin] = useState<Pair | 'pick' | null>(null);

  const load = async () => {
    const ws = await import('../watch/store');
    const [ts, events, idx, notes, copies, dropped] = await Promise.all([loadTournaments(), loadAllEvents(), listMatches(), listNotes(), ws.listCopies(), ws.loadDropped()]);
    setWatch({ copies, dropped });
    const matches = await loadMatches(idx.map((m) => m.id));
    const combined = await combineSaved(matches, ts);
    const count = new Map<string, number>();
    for (const n of notes) count.set(n.matchId, (count.get(n.matchId) ?? 0) + 1);
    const tracked = new Set([...combined.map((c) => c.match.tournamentId), ...copies.map((c) => c.ev)]);
    // Opens on the live event, else the one looked at last, else the newest with tracked games.
    const live = events.find((e) => e.status === 'live')?.tournamentId;
    const last = localStorage.getItem(K_TOUR);
    setTours(ts.filter((t) => tracked.has(t.id) || t.id === live).map((t) => withNames(t, matches)));
    setTourId([live, last].find((id) => id && ts.some((t) => t.id === id)) ?? combined.find((c) => ts.some((t) => t.id === c.match.tournamentId))?.match.tournamentId ?? null);
    setData({ combined, notes: count });
  };
  useEffect(() => void load(), []);
  const tour = tours?.find((t) => t.id === tourId);
  useEffect(() => {
    if (tour && data) setRows(gameRows(data.combined, tour, data.notes));
  }, [tour, data]);
  const pairs = useMemo(() => (tour && data ? pairsOf(data.combined, tour) : []), [tour, data]);
  const view = useMemo(() => tour && rows && bracketView(tour, rows), [tour, rows]);
  useDodgyItems([
    ...(tour ? [{ key: 'stats', label: 'Stats', icon: SECTION_ICON.stats, onClick: () => onStats(tour.id) }] : []),
    ...(pairs.length ? [{ key: 'join', label: 'Join two games', icon: SECTION_ICON.review, onClick: () => setJoin('pick') }] : []),
    { key: 'practice', label: 'Practice combining', icon: SECTION_ICON.review, onClick: () => onCombined(PRACTICE_KEY) },
  ]);
  const pick = (id: string) => {
    localStorage.setItem(K_TOUR, id);
    setTourId(id);
  };
  const open = (r: GameRow) => (r.copies > 1 ? onCombined(r.key) : onReplay(r.matchId));
  const name = (id: string) => tour?.teams.find((t) => t.id === id)?.name ?? '?';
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
      <PageHead
        title="Games"
        sub={
          tour && (
            <PagePick label="Event" text={tour.name} value={tour.id} onChange={pick}>
              {tours!.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </PagePick>
          )
        }
      />
      {!tours ? null : !tour ? (
        <p className="muted pad">No tracked games yet. Track a game in Scout and it shows up here.</p>
      ) : (
        <div className="pad">
          {pairs.filter((p) => p.ask).map((p) => (
            <button key={p.games.map((c) => c.key).join()} className="rv-settle" onClick={() => setJoin(p)}>
              <b>{name(p.games[0].match.teamA)} v {name(p.games[0].match.teamB)}: one game or two?</b>
              <span className="muted small">Scouts named it differently ›</span>
            </button>
          ))}
          {rows?.filter((r) => r.toSettle).map((r) => (
            <button key={r.key} className="rv-settle" onClick={() => open(r)}>
              <b>{name(r.teams[0])} v {name(r.teams[1])}: {r.toSettle} to settle</b>
              <span className="muted small">Scouts disagree ›</span>
            </button>
          ))}
          {view && <GamesByBracket key={tour.id} tour={tour} view={view} onOpen={open} />}
          {rows?.length === 0 && <p className="muted">No games tracked at this event yet.</p>}
          {watched.length > 0 && (
            <>
              <h3 className="lib-h">From watchers</h3>
              <ul className="rv-games">
                {watched.map((w) => (
                  <li key={w.g}>
                    <button onClick={() => setOpenWatch(w.g)}>
                      <span className="rv-result">{w.points.length} pts</span>
                      <b>{w.teams[0]} vs {w.teams[1]}</b>
                      <span className="muted small">{[`${w.watchers.filter((x) => !x.dropped).length} of ${w.watchers.length} watchers`, w.splits > 0 && `${w.splits} to check`, w.jumps.length > 0 && `${w.jumps.length} ${w.jumps.length === 1 ? 'note' : 'notes'}`].filter(Boolean).join(' · ')}</span>
                      <span aria-hidden>›</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {join && <JoinGames pairs={join === 'pick' ? pairs : [join]} name={name} onDone={() => (setJoin(null), void load())} onClose={() => setJoin(null)} />}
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
