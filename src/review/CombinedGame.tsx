// One game, put together from every scout's log (combining scouts' logs, step 3; AC's drawings CP-B and CP-C).
// Where each player went off the break, point by point: seen, not seen, or "?" where scouts disagree. Settling goes one
// question at a time, can stop anywhere, and never changes a log. The practice game is made up and never saved.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Group } from 'react-konva';
import PageHead, { PageUp } from '../components/PageHead';
import { Sheet } from '../components/Sheet';
import { UndoIcon } from '../components/UndoIcon';
import { defaultIn } from '../lib/defaultLayout';
import { listText } from '../lib/names';
import { Ic } from '../lib/lineIcons';
import { listLayouts, loadLayout } from '../lib/store';
import type { BunkerType, Layout } from '../lib/types';
import FieldView, { useFit } from '../track/FieldView';
import PlayerMark from '../track/PlayerMark';
import Replay from '../track/Replay';
import { RunLine } from '../track/RunMarks';
import { TeamBadge } from '../track/badges';
import { fieldOn, loadCopies } from '../track/combineSaved';
import { iconName, iconPlan } from '../track/iconShape';
import { TEAM_COLOR, score, teamSide } from '../track/logic';
import { begun, combine, type Combined, type Conflict, type ConflictOption } from '../track/merge';
import { brokeTo } from '../track/ownSteps';
import { type Pt, spot } from '../track/runs';
import { TOO_LITTLE } from '../track/scoutLogs';
import { matchParts, say } from '../track/sameGame';
import { startSpot } from '../track/startSpot';
import { keepMatch } from '../track/store';
import type { Match, Point, TeamKey, Tournament } from '../track/types';
import { isUnknown } from '../track/unknown';
import { useTeamColors } from '../track/useTeamColors';
import { PRACTICE_KEY, type Ask, bigName, pickOf, shortPlace, sidesOf, stillOpen, toSettle, withKeep, withOff, withPick, withSwap, withoutFix } from './settle';
import '../track/track.css';
import './combined.css';

interface Loaded { copies: Match[]; tour?: Tournament; layout?: Layout }
const TEAMS: TeamKey[] = ['A', 'B'];
/** The sides of a question, on the field and on its buttons. */
const SIDE = ['#0e7490', '#c2410c', '#7e22ce', '#4d7c0f'];
const LETTER = 'ABCDEFGH';
const pairs = (f: number[]): Pt[] => Array.from({ length: f.length >> 1 }, (_, i) => [f[i * 2], f[i * 2 + 1]]);

async function load(key: string, library: BunkerType[]): Promise<Loaded> {
  if (key !== PRACTICE_KEY) return loadCopies(key);
  // The default layout, or the newest on a device with none picked.
  const all = await listLayouts();
  const first = defaultIn(all) ?? all[0];
  const layout = first && (await loadLayout(first.id));
  return layout ? { ...(await import('./practiceLogs')).practiceLogs(layout, library), layout } : { copies: [] };
}

export default function CombinedGame({ gameKey, library, up }: { gameKey: string; library: BunkerType[]; up: { to: string; go: () => void } }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [team, setTeam] = useState<TeamKey | undefined>();
  const [at, setAt] = useState(0);
  const [view, setView] = useState<'game' | 'play'>('game');
  const [scouts, setScouts] = useState(false);
  /** What's being asked, in order, and where we are in it. */
  const [asks, setAsks] = useState<{ list: Ask[]; at: number } | null>(null);
  const [undo, setUndo] = useState<Array<{ base: Match; at: number }>>([]);
  useEffect(() => {
    let live = true;
    void load(gameKey, library).then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [gameKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const field = useMemo(() => data?.layout && fieldOn(data.layout, library), [data?.layout, library]);
  const c = useMemo(() => (data?.copies.length ? combine(data.copies, field) : null), [data?.copies, field]);
  const teamOf = (k: TeamKey) => c && data?.tour?.teams.find((t) => t.id === (k === 'A' ? c.match.teamA : c.match.teamB));
  const { colors, ink } = useTeamColors(TEAM_COLOR, teamOf('A') || undefined, teamOf('B') || undefined);
  if (!data) return <div className="loading">Loading…</div>;
  if (!c) return <div className="stats-page"><PageHead title="Combined game" sub={<PageUp to={up.to} onClick={up.go} />} /><p className="muted pad">{gameKey === PRACTICE_KEY ? 'Practice needs a layout. Make one in Fields first.' : 'This game isn’t here any more.'}</p></div>;

  const teamName = (k: TeamKey) => teamOf(k)?.name ?? '?';
  const player = (k: TeamKey, id: string) => teamOf(k)?.players.find((p) => p.id === id);
  const who = (k: TeamKey, id: string) => {
    const p = player(k, id);
    if (!p) return 'Unknown';
    const name = iconName(p.name, p.display);
    // Two with the same last name are told apart by their first.
    const same = teamOf(k)!.players.filter((q) => q !== p && iconName(q.name, q.display) === name);
    return !same.length ? name : same.some((q) => q.name[0] === p.name[0]) ? p.name : `${p.name[0]}. ${name}`;
  };
  /** One side of a disagreement, in words. */
  const text = (o: ConflictOption, k: Conflict) =>
    k.what === 'won' ? (o.winner === 'none' ? 'No point' : teamName(o.winner as TeamKey)) : k.what === 'five' ? listText(o.players!.map((id) => who(k.team!, id))) : bigName(o.text);
  const num = (k: TeamKey, id: string) => isUnknown(id) ? '?' : player(k, id)?.number || who(k, id).slice(0, 2);
  const save = (base: Match) => {
    setData({ ...data, copies: data.copies.map((m) => (m.id === base.id ? base : m)) });
    if (gameKey !== PRACTICE_KEY) void keepMatch(base);
  };
  const bunker = (id: string) => {
    const b = field?.spots.find((q) => q.id === id);
    return bigName((b && field?.name(b.x, b.y)) ?? 'a bunker');
  };
  // Answers go on the first copy, with any fixes the others already had.
  const base: Match = { ...c.copies[0], fixes: c.match.fixes };
  const left = toSettle(c, team);
  const points = begun(c.match.points);
  const p: Point | undefined = points[Math.min(at, points.length - 1)];
  const look: Look = { layout: data.layout, library, colors, ink, who, num, text, team: teamName };

  if (asks) {
    // Something settled by an earlier answer is passed over.
    const ask = asks.list[asks.at];
    const go = (next: Match | null) => {
      setUndo([...undo, { base, at: asks.at }]);
      if (next) save(next);
      const after = next ? combine(data.copies.map((m) => (m.id === next.id ? next : m)), field) : c;
      let i = asks.at + 1;
      while (i < asks.list.length && !stillOpen(after, asks.list[i])) i++;
      setAsks(i < asks.list.length ? { ...asks, at: i } : null);
    };
    const back = () => {
      const last = undo.at(-1)!;
      save(last.base);
      setUndo(undo.slice(0, -1));
      setAsks({ ...asks, at: last.at });
    };
    const k = ask.kind === 'spot' ? c.conflicts.find((x) => x.id === ask.id) : undefined;
    const log = ask.kind === 'mixed' ? c.logs.find((l) => l.copyId === ask.copyId) : undefined;
    return (
      <div className="stats-page combined">
        <PageHead title={asks.list.length > 1 ? `${asks.at + 1} of ${asks.list.length}` : 'Scouts disagree'} sub={<PageUp to="Combined game" onClick={() => setAsks(null)} />}>
          {undo.length > 0 && <button className="btn cg-undo" onClick={back}><UndoIcon /> Undo</button>}
        </PageHead>
        {k && <SpotAsk key={k.id} k={k} p={c.match.points[k.pointIndex]} look={look} onPick={(sides) => go(withPick(base, k.id, pickOf(k, sides)))} />}
        {log?.mixed && field && (
          <MixedAsk
            name={log.name}
            count={log.mixed.count}
            at={log.mixed.at}
            places={log.mixed.at.map(([x, y]) => bigName(field.name(x, y) ?? 'this bunker')) as [string, string]}
            look={look}
            onSwap={() => go(withSwap(base, log.copyId, log.mixed!.ids))}
            onKeep={() => go(withKeep(base, log.copyId, log.mixed!.ids))}
          />
        )}
      </div>
    );
  }

  const s = score(c.match);
  const title = `${teamName('A')} ${s.A}–${s.B} ${teamName('B')}`;
  if (view === 'play')
    return (
      <div className="stats-page combined">
        <PageHead title={title} sub={<PageUp to="Combined game" onClick={() => setView('game')} />} />
        <div className="pad"><Replay match={c.match} tour={data.tour} layout={data.layout} library={library} colors={TEAM_COLOR} first={points.indexOf(p)} /></div>
      </div>
    );

  const settle = (list: Ask[]) => {
    setUndo([]);
    setAsks({ list, at: 0 });
  };
  const logged = points.filter((q) => q.events.length).length;
  const names = c.logs.filter((l) => !l.off).map((l) => l.name);
  const here = c.conflicts.filter((k) => c.match.points[k.pointIndex] === p && (!team || !k.team || k.team === team));
  const lost = c.unplaced.filter((u) => c.match.points[u.pointIndex] === p && (!team || u.team === team));
  const parts = matchParts(c.copies).find((g) => g.flat().includes(c.copies[0])) ?? [];
  /** These logs are of another game after all. */
  const separate = (part: Match[]) => {
    const next = say(part, parts.filter((x) => x !== part).flat(), false, Date.now());
    void keepMatch(next);
    const copies = data.copies.map((m) => (m.id === next.id ? next : m));
    setData({ ...data, copies: matchParts(copies).map((g) => g.flat()).find((g) => g.some((m) => m.id === base.id))! });
  };
  return (
    <div className="stats-page combined">
      <PageHead title={title} sub={<PageUp to={up.to} onClick={up.go} />} />
      <div className="pad">
        {gameKey === PRACTICE_KEY && <p className="muted small cg-made">Practice: six made-up scouts. Nothing here is saved.</p>}
        <div className="cg-top">
          {left.length > 0 ? <button className="btn primary" onClick={() => settle(left)}>{left.length} to settle</button> : <b>Nothing to settle</b>}
          <span>{logged} of {points.length} points logged</span>
          <button className="pg-link" onClick={() => setScouts(true)}>{names.length > 3 ? `${names.slice(0, 2).join(', ')}, and ${names.length - 2} more` : names.join(', ')} ›</button>
        </div>
        <div className="seg-group cg-teams" role="group" aria-label="Which team">
          {[undefined, ...TEAMS].map((k) => <button key={k ?? 'all'} className={'btn seg' + (team === k ? ' on' : '')} onClick={() => setTeam(k)}>{k ? teamName(k) : 'Both teams'}</button>)}
        </div>
        <div className="cg-cols">
          <Grid c={c} points={points} teams={team ? [team] : TEAMS} at={at} onPoint={setAt} name={teamName} who={who} place={(x, y) => field?.name(x, y)} onAsk={(k) => settle([{ kind: 'spot', id: k.id }])} />
          {p && (
            <section className="cg-point">
              <div className="cg-top">
                <h3>Point {points.indexOf(p) + 1}</h3>
                <span className="muted small">{p.winner === 'A' || p.winner === 'B' ? `${teamName(p.winner)} won` : p.tied ? 'Scouts disagree who won' : p.done ? 'No point' : ''}</span>
                <button className="btn cg-play" onClick={() => setView('play')}><Ic n="play" /> Play</button>
              </div>
              <PointField p={p} look={look} />
              {here.map((k) => (
                <button key={k.id} className={'cg-ask' + (k.settled ? '' : ' open')} onClick={() => settle([{ kind: 'spot', id: k.id }])}>
                  <b>{k.what === 'same' ? 'One point, or two' : k.what === 'won' ? 'Who won' : k.what === 'five' ? 'Who played' : who(k.team!, k.player!)}</b>
                  <span>{k.settled ? sidesOf(k).map((i) => text(k.options[i], k)).join(', then ') || 'Left open' : k.options.map((o) => text(o, k)).join(' or ') + '?'}</span>
                  <span aria-hidden>›</span>
                </button>
              ))}
              {lost.map((u) => (
                <p key={u.team + u.name} className="muted small">{u.name} also logged {u.count === 1 ? 'someone' : `${u.count} players`} on {teamName(u.team)} without knowing who. That part is left out.</p>
              ))}
            </section>
          )}
        </div>
      </div>
      {scouts && (
        <Sheet title="Scouts" onClose={() => setScouts(false)}>
          <ul className="cg-scouts">
            {c.logs.map((l) => (
              <li key={l.copyId}>
                <div>
                  <b>{l.name}</b>
                  <span className="muted small">{l.points} {l.points === 1 ? 'point' : 'points'}{field && ` · ${l.of < TOO_LITTLE ? 'Too little to compare' : `Agrees on ${l.agree} of ${l.of}`}`}</span>
                </div>
                <button className={'btn seg' + (l.off ? '' : ' on')} aria-pressed={!l.off} disabled={!l.off && c.logs.filter((x) => !x.off).length === 1} onClick={() => save(withOff(base, l.copyId, !l.off))}>{l.off ? 'Left out' : 'Counts'}</button>
                {parts.length > 1 && parts.filter((x) => x.some((m) => m.id === l.copyId)).map((x) => (
                  <div key="part" className="cg-fix">
                    <span className="small">Named “{x[0].label || 'no name'}”</span>
                    {!x.some((m) => m.id === base.id) && <button className="btn" onClick={() => separate(x)}>Not this game</button>}
                  </div>
                ))}
                {(['swap', 'keep'] as const).flatMap((kind) =>
                  (base.fixes?.[l.copyId]?.[kind] ?? []).map((x, i) => (
                    <div key={kind + i} className="cg-fix">
                      <span className="small">{(typeof x === 'string' ? x.split('|') : x).map(bunker).join(' and ')} {kind === 'swap' ? 'are swapped' : 'left as is'}</span>
                      <button className="btn" onClick={() => save(withoutFix(base, l.copyId, kind, i))}>{kind === 'swap' ? 'Swap back' : 'Ask again'}</button>
                    </div>
                  )),
                )}
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}

/** Where each player broke to, in every point. */
function Grid({ c, points, teams, at, onPoint, name, who, place, onAsk }: { c: Combined; points: Point[]; teams: TeamKey[]; at: number; onPoint: (i: number) => void; name: (k: TeamKey) => string; who: (k: TeamKey, id: string) => string; place: (x: number, y: number) => string | undefined; onAsk: (k: Conflict) => void }) {
  return (
    <div className="cg-grid">
      <table>
        {teams.map((k) => {
          const players = [...new Set(points.flatMap((p) => (k === 'A' ? p.lineupA : p.lineupB)))];
          return (
            <tbody key={k}>
              <tr>
                <th><span className="cg-team"><TeamBadge name={name(k)} size={22} /> <span>{name(k)}</span></span></th>
                {points.map((p, i) => {
                  // Who won and who played are about the whole point.
                  const ask = c.conflicts.find((q) => q.pointIndex === i && !q.player && !q.settled && (!q.team || q.team === k));
                  return (
                    <th key={p.id} className={i === at ? 'now' : ''}>
                      {ask ? <button className="cg-q" onClick={() => onAsk(ask)} aria-label={ask.what === 'same' ? `Is point ${i + 1} one point, or two?` : `Scouts disagree about who ${ask.what === 'won' ? 'won' : 'played'} point ${i + 1}`}>{i + 1}?</button> : <button onClick={() => onPoint(i)} aria-label={`Point ${i + 1}`}>{i + 1}</button>}
                    </th>
                  );
                })}
              </tr>
              {players.map((id) => (
                <tr key={id}>
                  <td>{who(k, id)}</td>
                  {points.map((p, i) => {
                    const cls = (p.events.length ? '' : 'none') + (i === at ? ' now' : '');
                    if (!p.events.length || !(k === 'A' ? p.lineupA : p.lineupB).includes(id)) return <td key={p.id} className={cls} />;
                    const ask = c.conflicts.find((q) => q.pointIndex === i && q.team === k && q.player === id && !q.settled);
                    const broke = brokeTo(p, { team: k, player: id });
                    return (
                      <td key={p.id} className={cls}>
                        {ask ? <button className="cg-q" onClick={() => onAsk(ask)} aria-label={`Scouts disagree about ${who(k, id)} in point ${i + 1}`}>?</button> : (
                          <button onClick={() => onPoint(i)}>
                            {broke?.short && <i className="cg-hit" role="img" aria-label="Hit on the way to"><Ic n="cross" /></i>}
                            {broke ? shortPlace(place(broke.run.x, broke.run.y)) : <i className="cg-no" role="img" aria-label="Not seen" />}
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
      <p className="cg-key muted small"><i className="cg-no" /> Not seen <i className="cg-hit"><Ic n="cross" /></i> Hit on the way <i className="cg-q">?</i> Scouts disagree</p>
    </div>
  );
}

interface Look {
  layout?: Layout;
  library: BunkerType[];
  colors: Record<TeamKey, string>;
  ink: Record<TeamKey, string>;
  who: (k: TeamKey, id: string) => string;
  num: (k: TeamKey, id: string) => string;
  text: (o: ConflictOption, k: Conflict) => string;
  team: (k: TeamKey) => string;
}

/**
 * Everyone in a point, where they broke to. Someone nobody logged waits in the start box, faded. Someone hit on the way
 * lies partway along their run, marked ?, as in Scout.
 */
function Players({ p, look, r, faded, skip }: { p: Point; look: Look; r: number; faded?: boolean; skip?: string }) {
  return (
    <>
      {TEAMS.flatMap((k) =>
        (k === 'A' ? p.lineupA : p.lineupB).map((id, i, all) => {
          if (skip === `${k}:${id}`) return null;
          const { run, short = false } = brokeTo(p, { team: k, player: id }) ?? {};
          const side = teamSide(p, k);
          const start = startSpot(side, i, all.length, p);
          const [x, y] = !run ? start : short ? spot(run.path ? pairs(run.path) : [start, [run.x, run.y]], 0.5) : [run.x, run.y];
          return (
            <Group key={k + id} opacity={faded || !run ? 0.35 : 1}>
              {run?.path && !faded && <RunLine path={pairs(run.path)} color={look.colors[k]} />}
              <PlayerMark x={x} y={y} r={r} plan={iconPlan(undefined, side === 'left' ? 0 : 180)} alive={!short} color={look.colors[k]} ink={look.ink[k]} number={look.num(k, id)} name={faded || !run ? undefined : look.who(k, id) + (short ? ' ?' : '')} />
            </Group>
          );
        }),
      )}
    </>
  );
}

function PointField({ p, look }: { p: Point; look: Look }) {
  const [ref, fit] = useFit();
  return (
    <div className="cg-field" ref={ref}>
      <FieldView fit={fit} layout={look.layout} library={look.library}><Players p={p} look={look} r={Math.max(2, 11 / fit.scale)} /></FieldView>
    </div>
  );
}

const TITLE: Record<Conflict['what'], (n: string) => string> = {
  same: () => 'Is this one point, or two?',
  won: () => 'Who won this point?',
  five: () => 'Who played this point?',
  breakout: (n) => `Where did ${n} break to?`,
  spot: (n) => `Where did ${n} go next?`,
  out: (n) => `Was ${n} out?`,
  when: (n) => `When was ${n} out?`,
  log: (n) => `Whose log is right about ${n}?`,
};

/** One spot: every version on the field, and a tap on the right one. */
function SpotAsk({ k, p, look, onPick }: { k: Conflict; p: Point; look: Look; onPick: (sides: number[] | 'open') => void }) {
  const [ref, fit] = useFit();
  /** "Both": the places tapped so far, in the order they went. */
  const [order, setOrder] = useState<number[] | null>(null);
  /** How far along the runs are, 0 to 1. */
  const [t, setT] = useState(1);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const play = () => {
    cancelAnimationFrame(raf.current);
    const from = performance.now();
    const tick = (now: number) => {
      const v = Math.min(1, (now - from) / 1600);
      setT(v);
      if (v < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  const r = Math.max(2, 12 / fit.scale);
  const side = teamSide(p, k.team ?? 'A');
  const places = k.options.filter((o) => o.at);
  const picked = sidesOf(k);
  const tap = (i: number) => {
    if (!order) return onPick([i]);
    if (order.includes(i)) return setOrder(order.filter((x) => x !== i));
    if (order.length) return onPick([...order, i]);
    setOrder([i]);
  };
  const name = k.player ? look.who(k.team!, k.player) : '';
  // Two answers right beside each other are drawn side by side, so both can be seen.
  const drawn: Pt[] = [];
  for (const { at: a } of places) {
    let [x, y] = a!;
    while (drawn.some((q) => Math.hypot(q[0] - x, q[1] - y) < r * 2)) x += (x > 75 ? -1 : 1) * r;
    drawn.push([x, y]);
  }
  return (
    <div className="pad cg-one">
      <div>
        <h2>{TITLE[k.what](name)}</h2>
        <div className="cg-when">
          <span className="muted small">Point {k.pointIndex + 1}{k.what === 'breakout' ? ', off the break' : k.what === 'spot' ? ', after the break' : k.what === 'five' ? `, ${look.team(k.team!)}` : k.what === 'same' ? `. ${listText(k.options[0].names)} logged it at different times.${k.settled ? '' : ' It counts as two until you pick.'}` : ''}</span>
          {places.some((o) => (o.path?.length ?? 0) > 2) && <button className="btn" onClick={play}><Ic n="play" /> Play {places.length > 2 ? 'all' : 'both'}</button>}
        </div>
        <div className="cg-field" ref={ref}>
          <FieldView fit={fit} layout={look.layout} library={look.library}>
            <Players p={p} look={look} r={r * 0.85} faded={!!k.player} skip={places.length ? `${k.team}:${k.player}` : undefined} />
            {k.options.map((o, i) => {
              if (!o.at) return null;
              const path: Pt[] = o.path ? pairs(o.path) : [o.at];
              const [x, y] = path.length > 1 && t < 1 ? spot(path, t) : drawn[places.indexOf(o)];
              return (
                <Group key={i}>
                  {path.length > 1 && <RunLine path={path} color={SIDE[i % SIDE.length]} dash={i % 2 === 1} />}
                  <PlayerMark x={x} y={y} r={r} plan={iconPlan(undefined, side === 'left' ? 0 : 180)} alive color={SIDE[i % SIDE.length]} ink="#ffffff" number={LETTER[i]} name={look.text(o, k)} />
                </Group>
              );
            })}
          </FieldView>
        </div>
      </div>
      <div className="cg-answers">
        {order && <p><b>{order.length ? 'And then?' : 'Where did they go first?'}</b></p>}
        {k.options.map((o, i) => (
          <button key={i} className={'cg-side' + (order?.includes(i) || (!order && k.settled && picked.includes(i)) ? ' on' : '')} style={{ borderColor: SIDE[i % SIDE.length] }} onClick={() => tap(i)}>
            <i style={{ background: SIDE[i % SIDE.length] }}>{LETTER[i]}</i>
            <span><b>{look.text(o, k)}</b>{k.what !== 'same' && <span className="muted small">{o.names.join(', ')}</span>}</span>
          </button>
        ))}
        <div className="cg-foot">
          {places.length > 1 && <button className="btn" onClick={() => setOrder(order ? null : [])}>{order ? 'Not both' : 'Both, quick move'}</button>}
          <button className="btn" onClick={() => onPick('open')}>Leave it open</button>
        </div>
      </div>
    </div>
  );
}

/** One scout who seems to have two bunkers the other way round, all game. */
function MixedAsk({ name, count, at, places, look, onSwap, onKeep }: { name: string; count: number; at: [Pt, Pt]; places: [string, string]; look: Look; onSwap: () => void; onKeep: () => void }) {
  const [ref, fit] = useFit();
  return (
    <div className="pad cg-one">
      <div>
        <h2>{name} mixes up two bunkers</h2>
        <p className="muted small">Whole log, {count} spots</p>
        <div className="cg-field" ref={ref}>
          <FieldView fit={fit} layout={look.layout} library={look.library}>
            {at.map(([x, y], i) => <PlayerMark key={i} x={x} y={y} r={Math.max(2, 12 / fit.scale)} plan={iconPlan(undefined, 0)} alive color={SIDE[i]} ink="#ffffff" number={LETTER[i]} name={places[i]} />)}
          </FieldView>
        </div>
      </div>
      <div className="cg-answers">
        <p>{name} says <b>{places[0]}</b> where the others say <b>{places[1]}</b>, or the other way round.</p>
        <button className="btn primary" onClick={onSwap}>Swap them in {name}’s log</button>
        <button className="btn" onClick={onKeep}>Leave it as is</button>
      </div>
    </div>
  );
}
