import { useEffect, useState } from 'react';
import { Ic } from '../lib/lineIcons';

/**
 * A player's PBLeagues game stats, event by event (pbleagues.com/player-stats, pulled Dec 12 for every
 * World Cup 2026 Pro player). Matches, points played, and point wins, losses, and ties; no kills.
 * The data file is loaded only when a player page opens.
 */
type Data = {
  /** Event id: [name, start date, league if not the NXL]. */
  events: Record<string, [string, string, string?]>;
  teams: string[];
  /** Roster player id: [PBLeagues stats id, rows of [event id, team index, matches, points, W, L, T, division if not Pro]]. */
  players: Record<string, [string, Array<[number, number, number, number, number, number, number, string?]>]>;
};

let cache: Promise<Data> | undefined;
const load = () => (cache ??= import('./data/pbleaguesStats.json').then((m) => m.default as unknown as Data));

const pm = (n: number) => (n > 0 ? '+' + n : String(n));
const winPct = (w: number, pts: number) => (pts ? Math.round((w / pts) * 100) + '%' : '–');

export default function PbStats({ playerId }: { playerId: string }) {
  const [data, setData] = useState<Data | null>(null);
  /** Seasons tapped open. The newest one starts open; the rest fold into their year row. */
  const [open, setOpen] = useState<Set<string> | null>(null);
  useEffect(() => {
    let live = true;
    void load().then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, []);
  if (!data) return null;
  const entry = data.players[playerId];
  if (!entry) return null;
  const [sid, rows] = entry;
  const seasons = new Map<string, typeof rows>();
  for (const r of rows) {
    const year = (data.events[r[0]]?.[1] ?? '').slice(0, 4);
    seasons.set(year, [...(seasons.get(year) ?? []), r]);
  }
  return (
    <>
      <div className="ro-sec">
        PBLeagues stats ·{' '}
        <a href={'https://pbleagues.com/player-stats/' + sid} target="_blank" rel="noreferrer">
          pbleagues.com
        </a>
      </div>
      <div className="pbs-wrap">
        <table className="pbs">
          <thead>
            <tr>
              <th>Event</th>
              <th>Pts</th>
              <th>W–L–T</th>
              <th>+/−</th>
              <th>Win</th>
            </tr>
          </thead>
          <tbody>
            {[...seasons].map(([year, list], i) => {
              const t = list.reduce((a, r) => [a[0] + r[3], a[1] + r[4], a[2] + r[5], a[3] + r[6]], [0, 0, 0, 0]);
              const isOpen = open ? open.has(year) : i === 0;
              const toggle = () => {
                const next = new Set(open ?? [...seasons.keys()].slice(0, 1));
                if (isOpen) next.delete(year);
                else next.add(year);
                setOpen(next);
              };
              return [
                <tr key={year} className="pbs-season" onClick={toggle} aria-expanded={isOpen}>
                  <th>
                    <span className="pbs-chev">{isOpen ? <Ic n="down" /> : <Ic n="right" />}</span> {year}
                    {!isOpen && <span className="muted small"> · {list.length} event{list.length === 1 ? '' : 's'}</span>}
                  </th>
                  <th>{t[0]}</th>
                  <th>{t[1]}–{t[2]}–{t[3]}</th>
                  <th>{pm(t[1] - t[2])}</th>
                  <th>{winPct(t[1], t[0])}</th>
                </tr>,
                ...(isOpen ? list : []).map((r) => {
                  const [name, , league] = data.events[r[0]] ?? ['Event ' + r[0], ''];
                  const team = data.teams[r[1]];
                  return (
                    <tr key={year + r[0] + r[1]}>
                      <td>
                        {name}
                        <span className="muted small"> · {[league?.replace('NXL Europe', 'Europe'), r[7], team].filter(Boolean).join(' · ')}</span>
                      </td>
                      <td>{r[3]}</td>
                      <td>{r[4]}–{r[5]}–{r[6]}</td>
                      <td>{pm(r[4] - r[5])}</td>
                      <td>{winPct(r[4], r[3])}</td>
                    </tr>
                  );
                }),
              ];
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
