// Bunker cards (list item A4, Goldy Dec 15): how a set bunker was used in the games tracked on its layout.
// Who played it, how long it was held, who died out of it, who shot from it, and how points went when a team held it.
// Time is counted in tracked beats: Track logs beats, not seconds, so "held 40%" means 40% of the beats tracked.
// Pure (no store, no drawing), so it is tested on its own and only runs when a card is opened.

import type { Match, Phase, Point, Side, TeamKey, Tournament, TrackEvent } from './types';

/** A bunker on the layout, as the card needs it: where it is and how far its sides reach. */
export interface BunkerSpot {
  id: string;
  x: number;
  y: number;
  /** Rough radius of its footprint, in feet. */
  r: number;
}

/** How far outside a bunker's footprint a player still counts as playing it (feet). */
export const REACH = 4;

export interface UseRow {
  /** Team id from the tournament roster. */
  teamId: string;
  team: string;
  playerId?: string;
  name?: string;
  number?: string;
  /** Points they played this bunker in. */
  points: number;
  /** Beats they were alive in it. */
  beats: number;
  /** Beats of every point they played (for "held" as a share of their own time on this layout). */
  of: number;
  /** Got there in the breakout. */
  breakout: number;
  /** Marked out while in it. */
  died: number;
  /** Outs they were credited with while in it. */
  kills: number;
  /** Points their team won, of the points they played it. */
  won: number;
}

export interface BunkerCard {
  /** Tracked points on this layout (with at least one beat). */
  points: number;
  /** Points someone played it. */
  used: number;
  /** Beats tracked, and beats someone alive was in it. */
  beats: number;
  held: number;
  breakout: number;
  died: number;
  kills: number;
  teams: UseRow[];
  players: UseRow[];
  /** What the tracked games can't say, said plainly. */
  unknown: { outsNoSpot: number; unnamed: number; noShooter: number };
}

interface Live {
  team: TeamKey;
  player: string;
  x: number;
  y: number;
  alive: boolean;
}

const order = (phase: Phase, beat: number) => phase * 1000 + beat;
const sideOf = (p: Point, t: TeamKey): Side => (t === 'A' ? p.sideA : p.sideA === 'left' ? 'right' : 'left');

/** Start box spots, the same as Track's (src/track/logic.ts startSpot). */
function startSpot(side: Side, slot: number, count: number): [number, number] {
  return [side === 'left' ? 3.2 : 150 - 3.2, 60 + (slot - (count - 1) / 2) * 7];
}

/** Every beat of a point in play order, empty ones included (as Track's beatList). */
function beats(p: Point): Array<{ phase: Phase; beat: number }> {
  const max: [number, number, number] = [...p.beats] as [number, number, number];
  for (const e of p.events) max[e.phase] = Math.max(max[e.phase], e.beat);
  const out: Array<{ phase: Phase; beat: number }> = [];
  ([0, 1, 2] as Phase[]).forEach((ph) => {
    for (let b = 1; b <= max[ph]; b++) out.push({ phase: ph, beat: b });
  });
  return out;
}

/** Which bunker a spot is in: the nearest one whose footprint (plus REACH) covers it. */
export function bunkerFor(x: number, y: number, spots: BunkerSpot[]): string | undefined {
  let best: string | undefined;
  let bd = Infinity;
  for (const s of spots) {
    const d = Math.hypot(x - s.x, y - s.y);
    if (d <= s.r + REACH && d - s.r < bd) {
      bd = d - s.r;
      best = s.id;
    }
  }
  return best;
}

export interface Ctx {
  match: Match;
  tour?: Tournament;
}

/**
 * The card for one bunker, from every tracked match on its layout. Pass the bunker and its mirror twin together
 * to count "this bunker on your side": a team plays one Dorito off the left start and its twin off the right.
 */
export function bunkerCard(ids: string[], spots: BunkerSpot[], list: Ctx[]): BunkerCard {
  const mine = new Set(ids);
  const isMine = (x: number, y: number) => {
    const b = bunkerFor(x, y, spots);
    return !!b && mine.has(b);
  };
  const card: BunkerCard = { points: 0, used: 0, beats: 0, held: 0, breakout: 0, died: 0, kills: 0, teams: [], players: [], unknown: { outsNoSpot: 0, unnamed: 0, noShooter: 0 } };
  const teams = new Map<string, UseRow>();
  const players = new Map<string, UseRow>();
  const row = (map: Map<string, UseRow>, key: string, base: () => UseRow) => {
    let r = map.get(key);
    if (!r) map.set(key, (r = base()));
    return r;
  };

  for (const { match: m, tour } of list) {
    const teamId = (k: TeamKey) => (k === 'A' ? m.teamA : m.teamB);
    const teamOf = (k: TeamKey) => tour?.teams.find((t) => t.id === teamId(k));
    const teamRow = (k: TeamKey) => row(teams, teamId(k), () => blank(teamId(k), teamOf(k)?.name ?? 'Unknown team'));
    const playerRow = (k: TeamKey, pid: string) =>
      row(players, teamId(k) + ':' + pid, () => {
        const pl = teamOf(k)?.players.find((x) => x.id === pid);
        const unnamed = !pl || /^unknown$/i.test(pl.name.trim());
        return { ...blank(teamId(k), teamOf(k)?.name ?? 'Unknown team'), playerId: pid, name: unnamed ? 'Unknown' : pl.name, number: pl?.number };
      });

    for (const p of m.points) {
      const list = beats(p);
      if (!list.length) continue;
      card.points++;
      card.beats += list.length;
      // Everyone's own time on the layout, for their share held.
      (['A', 'B'] as TeamKey[]).forEach((t) => {
        teamRow(t).of += list.length;
        (t === 'A' ? p.lineupA : p.lineupB).forEach((pid) => (playerRow(t, pid).of += list.length));
      });
      const live = new Map<string, Live>();
      (['A', 'B'] as TeamKey[]).forEach((t) => {
        const ids = t === 'A' ? p.lineupA : p.lineupB;
        ids.forEach((pid, i) => {
          const [x, y] = startSpot(sideOf(p, t), i, ids.length);
          live.set(t + ':' + pid, { team: t, player: pid, x, y, alive: true });
        });
      });
      const evs: TrackEvent[] = p.events.map((e, i) => [e, i] as const).sort((a, b) => order(a[0].phase, a[0].beat) - order(b[0].phase, b[0].beat) || a[1] - b[1]).map(([e]) => e);
      let ei = 0;
      const inPoint = new Set<string>();
      const teamsIn = new Set<TeamKey>();
      let reachedEarly = false;
      for (const { phase, beat } of list) {
        const now = order(phase, beat);
        // Beat-by-beat: moves land, then anyone in the bunker alive at the end of the beat holds it.
        while (ei < evs.length && order(evs[ei].phase, evs[ei].beat) <= now) {
          const e = evs[ei++];
          const s = live.get(e.team + ':' + e.player);
          if (e.kind === 'out') {
            const at = !e.spotUnknown && isMine(e.x, e.y);
            if (e.spotUnknown) card.unknown.outsNoSpot++;
            if (at) {
              card.died++;
              teamRow(e.team).died++;
              playerRow(e.team, e.player).died++;
            }
            // A kill from here: the credited shooter was in this bunker when it happened.
            const sh = e.by ? live.get(e.by.team + ':' + e.by.player) : undefined;
            if (sh && sh.alive && isMine(sh.x, sh.y)) {
              card.kills++;
              teamRow(sh.team).kills++;
              playerRow(sh.team, sh.player).kills++;
            } else if (!e.by && at) card.unknown.noShooter++;
            if (s) s.alive = false;
          } else if (s && e.kind === 'move') {
            s.x = e.x;
            s.y = e.y;
          }
        }
        const here = [...live.values()].filter((s) => s.alive && isMine(s.x, s.y));
        for (const s of here) {
          const pr = playerRow(s.team, s.player);
          pr.beats++;
          const key = s.team + ':' + s.player;
          if (!inPoint.has(key)) {
            inPoint.add(key);
            pr.points++;
            if (phase === 0) {
              pr.breakout++;
              reachedEarly = true;
            }
            if (p.winner === s.team) pr.won++;
          }
          if (!teamsIn.has(s.team)) {
            teamsIn.add(s.team);
            const tr = teamRow(s.team);
            tr.points++;
            if (phase === 0) tr.breakout++;
            if (p.winner === s.team) tr.won++;
          }
        }
        if (here.length) card.held++;
        // Team beats: a beat counts once per team, however many of them are in it.
        new Set(here.map((s) => s.team)).forEach((t) => teamRow(t).beats++);
      }
      if (inPoint.size) card.used++;
      if (reachedEarly) card.breakout++;
    }
  }
  // Most time in it first, as a share of their own time (teams tracked more often don't win by volume).
  const byShare = (a: UseRow, b: UseRow) => b.beats / (b.of || 1) - a.beats / (a.of || 1) || b.points - a.points;
  card.teams = [...teams.values()].filter((r) => r.points || r.died || r.kills).sort(byShare);
  card.players = [...players.values()].filter((r) => r.points || r.died || r.kills).sort(byShare);
  card.unknown.unnamed = card.players.filter((r) => r.name === 'Unknown').length;
  return card;
}

function blank(teamId: string, team: string): UseRow {
  return { teamId, team, points: 0, beats: 0, of: 0, breakout: 0, died: 0, kills: 0, won: 0 };
}

/** "40%", or "–" when nothing was tracked. */
export const pct = (n: number, of: number) => (of > 0 ? Math.round((100 * n) / of) + '%' : '–');
