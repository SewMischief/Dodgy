import { useMemo, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { TeamBadge } from './badges';
import { DAYS, SUNDAY_ROUNDS, mergeSchedule, parseSchedule, whenKey } from './schedule';
import type { Game, Tournament } from './types';
import './rosters.css';

/**
 * Brackets and the game schedule. Build sets them up (paste from PBLeagues, then fix by hand);
 * Stats shows the same thing locked.
 */

const dayName = (d?: string) => {
  if (!d) return 'No day set';
  const i = DAYS.findIndex((x) => d.startsWith(x));
  const full = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i];
  return full ? full + d.slice(3) : d;
};

function useNames(tour: Tournament) {
  return useMemo(() => {
    const m = new Map(tour.teams.map((t) => [t.id, t]));
    return { name: (id: string) => m.get(id)?.name || 'Unknown team', ours: (id: string) => !!m.get(id)?.ours };
  }, [tour]);
}

/** Prelim brackets as standings cards; Sunday as columns of matchups. */
function Brackets({ tour }: { tour: Tournament }) {
  const { name, ours } = useNames(tour);
  const games = tour.games ?? [];
  const prelims = (tour.brackets ?? []).filter((b) => b.kind === 'prelim');
  const sundayNames = [...new Set([...(tour.brackets ?? []).filter((b) => b.kind === 'sunday').map((b) => b.name), ...games.filter((g) => !/^bracket /i.test(g.round) && g.round !== 'Prelims').map((g) => g.round)])].sort(
    (a, b) => (SUNDAY_ROUNDS.indexOf(a) + 1 || 99) - (SUNDAY_ROUNDS.indexOf(b) + 1 || 99),
  );
  if (!prelims.length && !sundayNames.length) return null;
  const rec = (teamId: string, round: string) => {
    let w = 0;
    let l = 0;
    for (const g of games) {
      if (g.upcoming || g.round !== round || (g.a !== teamId && g.b !== teamId)) continue;
      const us = g.a === teamId ? g.sa : g.sb;
      const them = g.a === teamId ? g.sb : g.sa;
      if (us > them) w++;
      else if (us < them) l++;
    }
    return { w, l };
  };
  return (
    <>
      {prelims.length > 0 && (
        <>
          <div className="ro-sec">Prelim brackets</div>
          <div className="sc-prelims">
            {prelims.map((b) => (
              <div key={b.id} className="sc-bracket">
                <div className="sc-bracket-name">{b.name}</div>
                {[...b.teamIds]
                  .map((id) => ({ id, ...rec(id, b.name) }))
                  .sort((x, y) => y.w - x.w || x.l - y.l)
                  .map((r) => (
                    <div key={r.id} className={'sc-bteam' + (ours(r.id) ? ' ours' : '')}>
                      <TeamBadge name={name(r.id)} size={24} />
                      <span className="sc-bteam-name">{name(r.id)}</span>
                      <span className="muted small">{r.w || r.l ? `${r.w}-${r.l}` : ''}</span>
                    </div>
                  ))}
              </div>
            ))}
          </div>
        </>
      )}
      {sundayNames.length > 0 && (
        <>
          <div className="ro-sec">Sunday</div>
          <div className="sc-sunday">
            {sundayNames.map((r) => {
              const list = games.filter((g) => g.round === r).sort((a, b) => whenKey(a) - whenKey(b));
              const teamsOnly = (tour.brackets ?? []).find((b) => b.name === r)?.teamIds ?? [];
              return (
                <div key={r} className="sc-col">
                  <div className="sc-bracket-name">{r}</div>
                  {list.map((g, i) => (
                    <div key={i} className="sc-match">
                      {(['a', 'b'] as const).map((k) => {
                        const id = g[k];
                        const s = k === 'a' ? g.sa : g.sb;
                        const o = k === 'a' ? g.sb : g.sa;
                        return (
                          <div key={k} className={'sc-mteam' + (!g.upcoming && s > o ? ' won' : '') + (ours(id) ? ' ours' : '')}>
                            <span className="sc-bteam-name">{name(id)}</span>
                            <b>{g.upcoming ? '' : s}</b>
                          </div>
                        );
                      })}
                      {g.time && <div className="muted small sc-mwhen">{[g.time, g.field].filter(Boolean).join(' · ')}</div>}
                    </div>
                  ))}
                  {!list.length && teamsOnly.map((id) => <div key={id} className="sc-mteam solo">{name(id)}</div>)}
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

/** Read-only, for Stats. */
export default function ScheduleView({ tours }: { tours: Tournament[] }) {
  const withAny = tours.filter((t) => t.games?.length || t.brackets?.length);
  if (!withAny.length) return <p className="muted pad">No brackets or schedule yet. Set them up in Build › Rosters › Schedule (paste them from pbleagues.com).</p>;
  return (
    <div className="sc-wrap">
      <p className="muted small">🔒 Locked here. Brackets and the schedule are set up and changed in Build › Rosters › Schedule.</p>
      {withAny.map((t) => (
        <div key={t.id}>
          {withAny.length > 1 && <h3>{t.division ? `${t.event ?? t.name} · ${t.division}` : t.name}</h3>}
          <Brackets tour={t} />
          <GameList tour={t} />
        </div>
      ))}
    </div>
  );
}

function GameList({ tour, onTour }: { tour: Tournament; onTour?: (t: Tournament) => void }) {
  const { name, ours } = useNames(tour);
  const [mine, setMine] = useState(false);
  const games = (tour.games ?? []).map((g, i) => ({ g, i }));
  const shown = games.filter(({ g }) => !mine || ours(g.a) || ours(g.b)).sort((x, y) => whenKey(x.g) - whenKey(y.g));
  const days = [...new Set(shown.map(({ g }) => dayName(g.day)))];
  const set = (i: number, patch: Partial<Game>) => onTour?.({ ...tour, games: (tour.games ?? []).map((g, j) => (j === i ? { ...g, ...patch } : g)) });
  const rounds = [...new Set([...(tour.brackets ?? []).map((b) => b.name), ...SUNDAY_ROUNDS])];
  const hasOurs = tour.teams.some((t) => t.ours);

  return (
    <>
      <div className="row gap sc-listhead">
        <div className="ro-sec spacer">Schedule ({tour.games?.length ?? 0} games)</div>
        {hasOurs && (
          <span className="ro-pos">
            <button className={'ro-chip' + (!mine ? ' on' : '')} onClick={() => setMine(false)}>All games</button>
            <button className={'ro-chip' + (mine ? ' on' : '')} onClick={() => setMine(true)}>Our games</button>
          </span>
        )}
      </div>
      {!shown.length && <p className="muted small">No games yet.</p>}
      {days.map((d) => (
        <div key={d} className="sc-day">
          <div className="sc-dayname">{d}</div>
          {shown
            .filter(({ g }) => dayName(g.day) === d)
            .map(({ g, i }) => {
              const us = ours(g.a) || ours(g.b);
              const res = (k: 'a' | 'b') => (g.upcoming ? '' : (k === 'a' ? g.sa > g.sb : g.sb > g.sa) ? ' won' : '');
              if (!onTour) {
                return (
                  <div key={i} className={'sc-game' + (us ? ' ours' : '')}>
                    <span className="sc-time">{g.time ?? '—'}</span>
                    <span className="sc-field muted small">{g.field ?? ''}</span>
                    <span className="ro-tag">{g.round}</span>
                    <span className={'sc-team right' + res('a')}>{name(g.a)}</span>
                    <span className="sc-score">{g.upcoming ? 'vs' : `${g.sa} – ${g.sb}`}</span>
                    <span className={'sc-team' + res('b')}>{name(g.b)}</span>
                  </div>
                );
              }
              return (
                <div key={i} className={'sc-game edit' + (us ? ' ours' : '')}>
                  <input className="sc-in time" value={g.time ?? ''} placeholder="Time" onChange={(e) => set(i, { time: e.target.value || undefined })} aria-label="Time" />
                  <select className="sc-in day" value={DAYS.find((x) => g.day?.startsWith(x)) ?? ''} onChange={(e) => set(i, { day: e.target.value || undefined })} aria-label="Day">
                    <option value="">Day</option>
                    {DAYS.map((x) => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                  </select>
                  <input className="sc-in field" value={g.field ?? ''} placeholder="Field" onChange={(e) => set(i, { field: e.target.value || undefined })} aria-label="Field" />
                  <input className="sc-in round" list="sc-rounds" value={g.round} onChange={(e) => set(i, { round: e.target.value })} aria-label="Round" />
                  <select className={'sc-in team' + res('a')} value={g.a} onChange={(e) => set(i, { a: e.target.value })} aria-label="Team">
                    {tour.teams.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                  <input className="sc-in score" inputMode="numeric" value={g.upcoming ? '' : String(g.sa)} placeholder="–" onChange={(e) => set(i, scorePatch(g, 'sa', e.target.value))} aria-label="Score" />
                  <input className="sc-in score" inputMode="numeric" value={g.upcoming ? '' : String(g.sb)} placeholder="–" onChange={(e) => set(i, scorePatch(g, 'sb', e.target.value))} aria-label="Score" />
                  <select className={'sc-in team' + res('b')} value={g.b} onChange={(e) => set(i, { b: e.target.value })} aria-label="Team">
                    {tour.teams.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                  <button className="btn ghost danger-text sc-del" onClick={() => onTour({ ...tour, games: (tour.games ?? []).filter((_, j) => j !== i) })} aria-label="Delete game">✕</button>
                </div>
              );
            })}
        </div>
      ))}
      <datalist id="sc-rounds">
        {rounds.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
    </>
  );
}

/** Typing a score marks the game played; clearing both marks it not played yet. */
function scorePatch(g: Game, k: 'sa' | 'sb', v: string): Partial<Game> {
  const n = v.replace(/\D/g, '');
  if (!n) {
    const other = k === 'sa' ? g.sb : g.sa;
    return g.upcoming || !other ? { sa: 0, sb: 0, upcoming: true } : { [k]: 0 };
  }
  return { [k]: Number(n), ...(g.upcoming ? { [k === 'sa' ? 'sb' : 'sa']: 0 } : {}), upcoming: undefined };
}

/** Build › Rosters › Schedule: the editable version. */
export function ScheduleEditor({ tour, onTour, onPaste }: { tour: Tournament; onTour: (t: Tournament) => void; onPaste: () => void }) {
  return (
    <div className="sc-wrap">
      {!(tour.games?.length || tour.brackets?.length) && (
        <div className="empty">
          <p>No brackets or schedule yet.</p>
          <p className="muted">Paste a team's roster page (it has that team's schedule) or the event's scores page from pbleagues.com. Teams have to be added first.</p>
          <button className="btn primary big" onClick={onPaste} disabled={!tour.teams.length}>📋 Paste schedule from PBLeagues</button>
        </div>
      )}
      <Brackets tour={tour} />
      <GameList tour={tour} onTour={onTour} />
    </div>
  );
}

export function newGame(tour: Tournament): Game {
  const [a, b] = tour.teams;
  return { round: 'Prelims', a: a?.id ?? '', b: b?.id ?? a?.id ?? '', sa: 0, sb: 0, upcoming: true };
}

export function SchedulePasteSheet({ tour, onDone, onClose }: { tour: Tournament; onDone: (t: Tournament, msg: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [skip, setSkip] = useState<Set<number>>(new Set());
  const parsed = useMemo(() => parseSchedule(text, tour), [text, tour]);
  const { name } = useNames(tour);
  const keep = parsed.games.filter((_, i) => !skip.has(i));
  return (
    <Sheet title="Paste a schedule from PBLeagues" onClose={onClose}>
      <div className="ro-paste">
        <div>
          <ol className="ro-steps">
            <li>On pbleagues.com, open a team's roster page for this event (it lists that team's games), or the event's scores page</li>
            <li>Select all, then Copy</li>
            <li>Paste it here. Games, times, fields, rounds and scores are picked out.</li>
          </ol>
          <textarea className="text-input ro-paste-box" value={text} onChange={(e) => (setText(e.target.value), setSkip(new Set()))} placeholder="Paste here" />
        </div>
        <div className="ro-found">
          <p className="muted small">
            {!tour.teams.length
              ? 'Add the teams first: games are matched to the teams in this tournament.'
              : parsed.games.length
                ? `Found ${parsed.games.length} games${parsed.skipped ? ` (${parsed.skipped} lines skipped: teams not in this tournament)` : ''}. Tap a game to leave it out. Games already here get the new time, field and score.`
                : text
                  ? 'No games found yet. Make sure the teams are added to this tournament first.'
                  : 'Games show up here after you paste.'}
          </p>
          <div className="ro-found-list">
            {parsed.games.map((g, i) => (
              <button
                key={i}
                className={'ro-found-row' + (skip.has(i) ? ' off' : '')}
                onClick={() =>
                  setSkip((s) => {
                    const n = new Set(s);
                    if (n.has(i)) n.delete(i);
                    else n.add(i);
                    return n;
                  })
                }
              >
                <span className="ro-check">{skip.has(i) ? '' : '✓'}</span>
                <span className="ro-found-name">
                  {name(g.a)} {g.sa !== undefined ? `${g.sa}–${g.sb}` : 'vs'} {name(g.b)}
                  <span className="muted small"> · {[g.round, g.day?.slice(0, 3), g.time].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="sheet-actions">
        <button className="btn" onClick={() => setText('')} disabled={!text}>Clear</button>
        <button
          className="btn primary"
          disabled={!keep.length}
          onClick={() => {
            const r = mergeSchedule(tour, keep);
            onDone(r.tour, `${r.added} game${r.added === 1 ? '' : 's'} added, ${r.updated} updated`);
          }}
        >
          Add {keep.length} game{keep.length === 1 ? '' : 's'}
        </button>
      </div>
    </Sheet>
  );
}
