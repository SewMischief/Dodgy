import { useEffect, useMemo, useState } from 'react';
import type { BunkerType, Layout } from '../lib/types';
import { footprintRadius, typeById } from '../lib/library';
import { listMatches, loadMatches, loadTournaments } from '../track/store';
import { bunkerCard, pct, type BunkerSpot, type Ctx, type UseRow } from '../track/bunkerStats';

interface Props {
  layout: Layout;
  library: BunkerType[];
  bunkerId: string;
  onClose: () => void;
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
export default function BunkerCard({ layout, library, bunkerId, onClose }: Props) {
  const [games, setGames] = useState<Ctx[] | null>(null);
  const [by, setBy] = useState<By>('teams');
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
        <button className="btn icon" onClick={onClose} aria-label="Close">✕</button>
      </header>
      {!card ? (
        <p className="muted small">Loading…</p>
      ) : card.points === 0 ? (
        <p className="muted small">No games tracked on this layout yet.</p>
      ) : (
        <>
          <div className="bc-nums">
            <Num big={pct(card.held, card.beats)} label="of moments held" />
            <Num big={pct(card.used, card.points)} label={`of points played (${card.used}/${card.points})`} />
            <Num big={String(card.breakout)} label="got here on the break" />
            <Num big={String(card.died)} label="died in it" />
            <Num big={String(card.kills)} label="kills from it" />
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
                  <th title="Share of their own tracked moments spent in it">Held</th>
                  <th title="Points they played it">Pts</th>
                  <th title="Died in it">Died</th>
                  <th title="Kills from it">Kills</th>
                  <th title="Points won when they played it">Won</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 8).map((r) => (
                  <tr key={r.teamId + (r.playerId ?? '')}>
                    <td>{label(r, by)}</td>
                    <td>{pct(r.beats, r.of)}</td>
                    <td>{r.points}</td>
                    <td>{r.died}</td>
                    <td>{r.kills}</td>
                    <td>{pct(r.won, r.points)}</td>
                  </tr>
                ))}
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

function label(r: UseRow, by: By): string {
  if (by === 'teams') return r.team;
  return (r.number ? `#${r.number} ` : '') + (r.name ?? 'Unknown') + ` · ${r.team}`;
}

/** Says plainly what the tracked games can't tell. */
function notKnown(c: NonNullable<ReturnType<typeof bunkerCard>>): string {
  const bits = [`From ${c.points} tracked points. Held = share of their own tracked moments (not seconds).`];
  if (c.unknown.outsNoSpot) bits.push(`${c.unknown.outsNoSpot} outs on this layout had no spot logged, so they can't count here.`);
  if (c.unknown.unnamed) bits.push(`${c.unknown.unnamed} player${c.unknown.unnamed > 1 ? 's' : ''} not named.`);
  if (c.unknown.noShooter) bits.push(`${c.unknown.noShooter} death${c.unknown.noShooter > 1 ? 's' : ''} here had no shooter logged.`);
  return bits.join(' ');
}
