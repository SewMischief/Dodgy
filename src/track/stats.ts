import type { Match, Phase, Point, Side, TeamKey, Tournament, TrackEvent, PenaltyLevel } from './types';
import { beatList, evOrder, lineup, normX, pkey, sortEvents, teamSide } from './logic';
import { isUnknown } from './unknown';
import { fmtSecs } from './watch';
import { aliveFor, cutShort, isOwn } from './ownSteps';

export interface Filter {
  teamId?: string;
  playerId?: string;
  phase?: Phase;
  side?: Side;
  /** Only points against this team. */
  opponentId?: string;
}

export interface PlayerRow {
  teamId: string;
  playerId: string;
  name: string;
  number: string;
  team: string;
  played: number;
  /** Games they were seen playing in (E3: a percent needs sightings from 2+ games). */
  games: number;
  teamPoints: number;
  kills: number;
  deaths: number;
  survived: number;
  died: number;
  /** Team moments lived, over `beatPoints` points that had them (before v3.89). */
  beatsLived: number;
  beatPoints: number;
  /** Real seconds lived, over `timedPoints` points where that's known. */
  secsLived: number;
  timedPoints: number;
  survivedBreakout: number;
  penalties: number;
}

export interface HeatPt {
  x: number;
  y: number;
  w?: number;
  shooting?: boolean;
}

export interface TeamRow {
  points: number;
  won: number;
  lost: number;
  none: number;
  /** Combined games: scouts disagree about who won. */
  tied: number;
  bySide: Record<Side, { played: number; won: number }>;
  byBreakout: Record<string, { played: number; won: number }>;
  lostByPhase: [number, number, number];
  killedByPhase: [number, number, number];
  aliveAtPhase: Array<{ sum: number; n: number }>;
  penalties: Record<PenaltyLevel, number>;
  causes: Record<string, number>;
}

export interface Stats {
  players: PlayerRow[];
  team?: TeamRow;
  heat: { breakout: HeatPt[]; looking: HeatPt[]; shootingFrom: HeatPt[]; shotAt: HeatPt[] };
  matches: number;
  points: number;
}

export interface Ctx {
  match: Match;
  tour?: Tournament;
}

export const teamIdOf = (m: Match, k: TeamKey) => (k === 'A' ? m.teamA : m.teamB);

export function computeStats(list: Ctx[], f: Filter): Stats {
  const rows = new Map<string, PlayerRow>();
  const heat: Stats['heat'] = { breakout: [], looking: [], shootingFrom: [], shotAt: [] };
  let team: TeamRow | undefined;
  if (f.teamId) {
    team = {
      points: 0,
      won: 0,
      lost: 0,
      none: 0,
      tied: 0,
      bySide: { left: { played: 0, won: 0 }, right: { played: 0, won: 0 } },
      byBreakout: {},
      lostByPhase: [0, 0, 0],
      killedByPhase: [0, 0, 0],
      aliveAtPhase: [
        { sum: 0, n: 0 },
        { sum: 0, n: 0 },
        { sum: 0, n: 0 },
      ],
      penalties: { minor: 0, major: 0, gross: 0 },
      causes: {},
    };
  }
  let matches = 0;
  let pointsCount = 0;
  const seenIn = new Map<PlayerRow, Set<string>>();

  for (const { match: m, tour } of list) {
    const keys = (['A', 'B'] as TeamKey[]).filter((k) => !f.teamId || teamIdOf(m, k) === f.teamId);
    if (!keys.length) continue;
    if (f.opponentId && !keys.some((k) => teamIdOf(m, k === 'A' ? 'B' : 'A') === f.opponentId)) continue;
    let used = false;
    const info = (k: TeamKey, pid: string) => {
      const t = tour?.teams.find((x) => x.id === teamIdOf(m, k));
      const p = t?.players.find((x) => x.id === pid);
      return { team: t?.name ?? '?', name: p?.name ?? 'Unknown', number: p?.number ?? '' };
    };
    const row = (k: TeamKey, pid: string) => {
      const id = teamIdOf(m, k) + ':' + pid;
      let r = rows.get(id);
      if (!r) {
        const i = info(k, pid);
        r = { teamId: teamIdOf(m, k), playerId: pid, ...i, played: 0, games: 0, teamPoints: 0, kills: 0, deaths: 0, survived: 0, died: 0, beatsLived: 0, beatPoints: 0, secsLived: 0, timedPoints: 0, survivedBreakout: 0, penalties: 0 };
        rows.set(id, r);
      }
      return r;
    };

    m.points.forEach((p: Point) => {
      if (!p.done || !p.started) return;
      const bl = beatList(p);
      const beatIndex = (e: Pick<TrackEvent, 'phase' | 'beat'>) => bl.findIndex((b) => b.phase === e.phase && b.beat === e.beat) + 1;
      // Before v4.40, a penalty on someone already out put them out a second time.
      const gone = new Set<string>();
      const evs = sortEvents(p.events).filter((e) => e.kind !== 'out' || (!gone.has(pkey(e.team, e.player)) && gone.add(pkey(e.team, e.player))));
      for (const k of keys) {
        const side = teamSide(p, k);
        if (f.side && side !== f.side) continue;
        const opp: TeamKey = k === 'A' ? 'B' : 'A';
        if (f.opponentId && teamIdOf(m, opp) !== f.opponentId) continue;
        used = true;
        pointsCount++;
        const ids = lineup(p, k);
        // Everyone on the team's roster who could have played: count team points for % of points played.
        const t = tour?.teams.find((x) => x.id === teamIdOf(m, k));
        for (const pl of t?.players ?? []) row(k, pl.id).teamPoints++;
        const inPhase = (e: TrackEvent) => f.phase === undefined || e.phase === f.phase;

        for (const pid of ids) {
          if (f.playerId && f.playerId !== pid) continue;
          // An "I don't know" blank counts for the team only, never as a player row.
          if (isUnknown(pid)) continue;
          const r = row(k, pid);
          r.played++;
          if (!seenIn.has(r)) seenIn.set(r, new Set());
          seenIn.get(r)!.add(m.id);
          const out = evs.find((e) => e.kind === 'out' && e.team === k && e.player === pid);
          const own = isOwn(p);
          const lived = own ? aliveFor(p, { team: k, player: pid }) : undefined;
          if (!own) r.beatPoints++;
          if (lived !== undefined) {
            r.timedPoints++;
            r.secsLived += lived / 1000;
          }
          if (out) {
            r.died++;
            if (inPhase(out)) r.deaths++;
            if (!own) r.beatsLived += Math.max(0, beatIndex(out) - 1);
            if (out.phase > 0) r.survivedBreakout++;
          } else if (!p.open?.[`${k}:${pid}`]?.out) {
            r.survived++;
            if (!own) r.beatsLived += bl.length;
            r.survivedBreakout++;
          }
          r.penalties += evs.filter((e) => e.kind === 'penalty' && e.team === k && e.player === pid && inPhase(e)).length;

          // Heat maps, as if the team started on the left.
          const first = evs.find((e) => e.kind === 'move' && e.phase === 0 && e.team === k && e.player === pid);
          // Hit on the way: where they were headed isn't where they got to.
          const made = first && !(isOwn(p) && cutShort(p, { team: k, player: pid }) === 1);
          if (made && (f.phase === undefined || f.phase === 0)) heat.breakout.push({ x: normX(first.x, side), y: first.y, shooting: first.shooting });
          if (first) {
            for (const a of evs) {
              if (a.kind !== 'aim' || a.team !== k || a.player !== pid || a.phase !== 0) continue;
              if (evOrder(a) < evOrder(first)) continue;
              if (f.phase !== undefined && f.phase !== 0) continue;
              // A shot nobody aimed says nothing about where they looked.
              if (a.tx === undefined && a.shot) continue;
              heat.looking.push({ x: normX(a.tx ?? a.x, side), y: a.ty ?? a.y });
            }
          }
          for (const a of evs) {
            if (a.team !== k || a.player !== pid || !inPhase(a)) continue;
            if (a.kind === 'aim') heat.shootingFrom.push({ x: normX(a.x, side), y: a.y });
            // With steps of their own, each shot on the run is already counted from where it was fired.
            if (a.kind === 'move' && a.shooting && !(own && evs.some((e) => e.shot && e.team === k && e.player === pid && e.beat === a.beat))) heat.shootingFrom.push({ x: normX(a.x, side), y: a.y, shooting: true });
          }
          if (out && inPhase(out) && out.cause !== 'Pulled on penalty' && !out.spotUnknown) heat.shotAt.push({ x: normX(out.x, side), y: out.y });
        }
        // Credited eliminations only.
        for (const e of evs) {
          if (e.kind !== 'out' || !e.by || e.by.team !== k || !inPhase(e)) continue;
          if (f.playerId && f.playerId !== e.by.player) continue;
          if (isUnknown(e.by.player)) continue;
          row(k, e.by.player).kills++;
        }

        if (team) {
          team.points++;
          // While scouts disagree about who won, it's nobody's win or loss.
          const counts = p.tied ? 0 : 1;
          const won = p.winner === k;
          if (won) team.won++;
          else if (p.tied) team.tied++;
          else if (p.winner === 'none') team.none++;
          else team.lost++;
          team.bySide[side].played += counts;
          if (won) team.bySide[side].won++;
          const bo = (k === 'A' ? p.breakoutA : p.breakoutB) ?? '';
          team.byBreakout[bo] = team.byBreakout[bo] ?? { played: 0, won: 0 };
          team.byBreakout[bo].played += counts;
          if (won) team.byBreakout[bo].won++;
          for (const e of evs) {
            if (e.kind === 'out' && e.team === k) team.lostByPhase[e.phase]++;
            if (e.kind === 'out' && e.team === opp) team.killedByPhase[e.phase]++;
            if (e.kind === 'penalty' && e.team === k) team.penalties[e.level ?? 'minor']++;
          }
          ([0, 1, 2] as Phase[]).forEach((ph) => {
            if (!bl.some((b) => b.phase === ph)) return;
            const lost = evs.filter((e) => e.kind === 'out' && e.team === k && e.phase < ph).length;
            team!.aliveAtPhase[ph].sum += Math.max(0, ids.length - lost);
            team!.aliveAtPhase[ph].n++;
          });
          if (p.cause) team.causes[p.cause] = (team.causes[p.cause] ?? 0) + 1;
        }
      }
    });
    if (used) matches++;
  }

  let players = [...rows.values()].filter((r) => r.played > 0 || r.kills > 0);
  if (f.playerId) players = players.filter((r) => r.playerId === f.playerId);
  players.sort((a, b) => b.played - a.played || b.kills - a.kills);
  for (const [r, g] of seenIn) r.games = g.size;
  return { players, team, heat, matches, points: pointsCount };
}

export const kd = (r: PlayerRow) => (r.deaths ? r.kills / r.deaths : r.kills);
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
/**
 * Life, on average: real seconds when any point has them, else team moments from games before v3.89. The two are never
 * mixed. Undefined = nothing says.
 */
export function lifeOf(r: PlayerRow): { by: 'time' | 'moments'; n: number; points: number } | undefined {
  if (r.timedPoints) return { by: 'time', n: r.secsLived / r.timedPoints, points: r.timedPoints };
  return r.beatPoints ? { by: 'moments', n: r.beatsLived / r.beatPoints, points: r.beatPoints } : undefined;
}
export const lifeText = (r: PlayerRow) => {
  const l = lifeOf(r);
  return !l ? '–' : l.by === 'time' ? fmtSecs(l.n) : l.n.toFixed(1);
};
/** How many of their points it's about, when that isn't all of them. */
export const lifeOver = (r: PlayerRow) => {
  const l = lifeOf(r);
  return l && l.points < r.played ? `${l.points} of ${r.played}` : '';
};
/** What that number is, in words. */
export function lifeLabel(r: PlayerRow): string {
  const l = lifeOf(r);
  if (!l) return 'Time alive: not known';
  const over = lifeOver(r);
  return l.by === 'moments' ? `Moments lived on average${over && ` (${over} points)`}` : `Time alive on average${over && ` (${over} points timed)`}`;
}
