import { useEffect, useMemo, useState } from 'react';
import type { BunkerType, Layout } from '../lib/types';
import { footprintRadius, typeById } from '../lib/library';
import { listMatches, loadMatches, loadTournaments } from '../track/store';
import { bunkerCard, held, type BunkerCard as BunkerStats, type BunkerSpot, type Ctx, type UseRow, type Watched } from '../track/bunkerStats';
import { fmtSecs, MIN_GAMES, MIN_SEEN, notEnough } from '../track/watch';
import { WatchAt } from '../track/BroadcastFields';
import { Ic } from '../lib/lineIcons';

interface Props {
  layout: Layout;
  library: BunkerType[];
  bunkerId: string;
  onClose: () => void;
  /** Starts a note on this bunker. Not in Field Day. */
  onNote?: () => void;
}

/** Every tracked game played on this layout. Loaded once per layout, only when a card is opened. */
const cache = new Map<string, Promise<Ctx[]>>();
async function gamesOn(layoutId: string): Promise<Ctx[]> {
  const tours = await loadTournaments(true);
  const sums = await listMatches(true);
  const ms = await loadMatches(sums.map((s) => s.id));
  return ms
    .map((m) => ({ match: m, tour: tours.find((t) => t.id === m.tournamentId) }))
    .filter(({ match, tour }) => (match.layoutId ?? tour?.layoutId) === layoutId);
}

type By = 'teams' | 'players';

/** A set bunker's card (list item A4): how it was used in the games tracked on its layout. */
export default function BunkerCard({ layout, library, bunkerId, onClose, onNote }: Props) {
  const [games, setGames] = useState<Ctx[] | null>(null);
  const [by, setBy] = useState<By>('teams');
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let p = cache.get(layout.id);
    if (!p) cache.set(layout.id, (p = gamesOn(layout.id)));
    let live = true;
    void p.then((g) => live && setGames(g));
    return () => {
      live = false;
    };
  }, [layout.id]);

  const spots = useMemo<BunkerSpot[]>(
    () =>
      layout.bunkers.flatMap((b) => {
        const t = typeById(library, b.typeId);
        return t && t.shape !== 'startbase' ? [{ id: b.id, x: b.x, y: b.y, r: footprintRadius(t, b.orientation) }] : [];
      }),
    [layout.bunkers, library],
  );
  const b = layout.bunkers.find((x) => x.id === bunkerId);
  const t = b && typeById(library, b.typeId);
  // Its mirror twin counts too: a team plays this one off one start and the twin off the other.
  const twin = b?.twinId && layout.bunkers.some((x) => x.id === b.twinId) ? b.twinId : undefined;
  const card = useMemo(() => (games ? bunkerCard(twin ? [bunkerId, twin] : [bunkerId], spots, games) : null), [games, bunkerId, twin, spots]);
  if (!b || !t) return null;

  const rows = card ? (by === 'teams' ? card.teams : card.players) : [];
  const title = b.name || t.name;
  return (
    <section className="bunker-card" aria-label={`${title} card`}>
      <header className="bc-head">
        <div>
          <b>{title}</b>
          {b.name && <span className="muted small"> · {t.name}</span>}
          {twin && <span className="muted small"> · both sides</span>}
        </div>
        <button className="btn icon" onClick={onClose} aria-label="Close"><Ic n="cross" /></button>
      </header>
      {onNote && (
        <div className="bc-notes">
          {(layout.notes ?? []).filter((n) => n.about?.id === bunkerId).map((n) => <p key={n.id}>{n.text}</p>)}
          <button className="btn" onClick={onNote}><Ic n="edit" /> Note</button>
        </div>
      )}
      {!card ? (
        <p className="muted small">Loading…</p>
      ) : card.points === 0 ? (
        <p className="muted small">No games tracked on this layout yet.</p>
      ) : (
        <>
          <p className="bc-watch">{watchLine(card)}</p>
          <div className="bc-nums">
            <HeldNum w={card.w} />
            <Num big={`${card.used} of ${card.points}`} label="points someone was seen in it" />
            <Num big={String(card.breakout)} label="got here on the break (seen)" />
            <Num big={String(card.died)} label="died in it (seen)" />
            <Num big={String(card.kills)} label="kills from it (seen)" />
          </div>
          <div className="bc-tabs" role="tablist">
            {(['teams', 'players'] as By[]).map((k) => (
              <button key={k} role="tab" aria-selected={by === k} className={'bc-tab' + (by === k ? ' on' : '')} onClick={() => setBy(k)}>
                {k === 'teams' ? 'By team' : 'By player'}
              </button>
            ))}
          </div>
          {rows.length === 0 ? (
            <p className="muted small">Nobody played it in the tracked games.</p>
          ) : (
            <table className="bc-table">
              <thead>
                <tr>
                  <th>{by === 'teams' ? 'Team' : 'Player'}</th>
                  <th title="Share of their own watched time spent in it">Held</th>
                  <th title="Points they were seen in it">Seen</th>
                  <th title="Died in it">Died</th>
                  <th title="Kills from it">Kills</th>
                  <th title="Points won, of the points they were seen in it">Won</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 8).flatMap((r) => {
                  const k = r.teamId + (r.playerId ?? '');
                  const h = held(r);
                  const rowsOut = [
                    <tr key={k} className={'bc-row' + (open === k ? ' open' : '')} onClick={() => setOpen(open === k ? null : k)}>
                      <td>{label(r, by)}</td>
                      {h ? <td><b>{Math.round(h.share * 100)}%</b></td> : <td className="bc-thin">{thin(r)}</td>}
                      <td>{r.points}</td>
                      <td>{r.died}</td>
                      <td>{r.kills}</td>
                      <td className="bc-nowrap">{r.won}/{r.points}</td>
                    </tr>,
                  ];
                  if (open === k)
                    rowsOut.push(
                      <tr key={k + ':pts'} className="bc-pts">
                        <td colSpan={6}>
                          <span className="muted small">Seen in it:</span>
                          {r.seenIn.map((s, i) => (
                            <span key={i} className="bc-pt">
                              {s.label ? s.label + ' · ' : ''}Point {s.point} <WatchAt video={s.video} stream={s.stream} />
                            </span>
                          ))}
                        </td>
                      </tr>,
                    );
                  return rowsOut;
                })}
              </tbody>
            </table>
          )}
          <p className="bc-note muted small">{notKnown(card)}</p>
        </>
      )}
    </section>
  );
}

function Num({ big, label }: { big: string; label: string }) {
  return (
    <div className="bc-num">
      <b>{big}</b>
      <span>{label}</span>
    </div>
  );
}

/** The card's big held number: a percent only with enough watched data, else plainly not enough. */
function HeldNum({ w }: { w: Watched }) {
  const h = held(w);
  if (!h && !(w.wPts + w.only)) return <Num big="–" label="held: nothing to count yet" />;
  if (!h) return <Num big="–" label={`held: not enough watched data (needs ${MIN_SEEN} points from ${MIN_GAMES} games)`} />;
  const big = Math.round(h.share * 100) + '%';
  return h.by === 'time' ? <Num big={big} label={`of watched time held (${fmtSecs(w.secs)} of ${fmtSecs(w.secsOf)})`} /> : <Num big={big} label={`of watched moments held (${w.wBeats} of ${w.wOf} moments)`} />;
}

/** A row's held cell before there's enough: what was seen, and why there's no percent yet. */
function thin(r: UseRow): string {
  const n = r.wPts + r.only;
  if (!n) return 'nothing to count yet';
  // Enough of both kinds, but older games (moments) and newer ones (time) can't share one percent.
  return `in it ${r.wIn} of ${n} watched · ${notEnough(r.wPts || r.tPts, r.wPts ? r.wGames : r.tGames)}`;
}

/** Says up front what the held numbers come from. */
function watchLine({ w, points, unmarked }: BunkerStats): string {
  const newer = unmarked ? ` ${unmarked} newer point${unmarked === 1 ? ' doesn’t' : 's don’t'} count here yet, because Dodgy can’t tell which players the scout was following.` : '';
  const timed = w.secsOf > 0 ? `, ${fmtSecs(w.secsOf)} of it timed by a real clock${w.tPts < w.wPts + w.only ? ` (${w.tPts} of ${w.wPts + w.only} points, so held uses moments)` : ''}` : '';
  const n = w.wPts + w.only;
  if (!n) return `There’s no held percent yet, because none of these points have watched time.${newer}`;
  const left = points - n - unmarked;
  return `Held counts only watched time: ${n} point${n === 1 ? '' : 's'} with everyone watched${timed}.${left ? ` ${left} not fully watched, so they're left out, not counted as empty.` : ''}${newer}`;
}

function label(r: UseRow, by: By): string {
  if (by === 'teams') return r.team;
  return (r.number ? `#${r.number} ` : '') + (r.name ?? 'Unknown') + ` · ${r.team}`;
}

/** Says plainly what the tracked games can't tell. */
function notKnown(c: NonNullable<ReturnType<typeof bunkerCard>>): string {
  const bits = [`From ${c.points} tracked points. Seen = logged. Not logged is "not seen", never "didn't do it". Tap a row to see its points.`];
  if (c.unknown.outsNoSpot) bits.push(`${c.unknown.outsNoSpot} outs on this layout had no spot logged, so they can't count here.`);
  if (c.unknown.unnamed) bits.push(`${c.unknown.unnamed} player${c.unknown.unnamed > 1 ? 's' : ''} not named.`);
  if (c.unknown.noShooter) bits.push(`${c.unknown.noShooter} death${c.unknown.noShooter > 1 ? 's' : ''} here had no shooter logged.`);
  if (c.unknown.shooterSpot) bits.push(`${c.unknown.shooterSpot} kill${c.unknown.shooterSpot > 1 ? 's' : ''} may have come from here: the shooter moved around then, so the spot isn’t known.`);
  return bits.join(' ');
}
