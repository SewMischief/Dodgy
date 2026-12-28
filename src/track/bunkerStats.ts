// Bunker cards (list item A4, Goldy Dec 15): how a set bunker was used in the games tracked on its layout.
// Who played it, how long it was held, who died out of it, who shot from it, and how points went when a team held it.
// Held % uses only watched stretches (E3, src/track/watch.ts): real seconds when the clock or video gives them, else
// watched beats. Counts ("seen") use everything logged, since a logged sighting is a fact; a missing one is "not seen".
// Pure (no store, no drawing), so it is tested on its own and only runs when a card is opened.

import { startSpot } from './startSpot.ts';
import type { Match, Phase, Point, Side, TeamKey, Tournament, TrackEvent } from './types';
import { beatSeconds, enough, everyoneWatched, ord, pointSeconds, watched } from './watch.ts';
import { isUnknown } from './unknown.ts';
import { type Own, aliveFor, cutShort, isOwn, lengthOf, maybeAt, onField, outTap, playedOf, spotsHeld, stepsSet } from './ownSteps.ts';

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

/** What the watched stretches say (E3). Percents come only from these. */
export interface Watched {
  /** Points with at least one watched beat, and how many of those they were seen in it. */
  wPts: number;
  wIn: number;
  /** Watched beats in it, of watched beats. */
  wBeats: number;
  wOf: number;
  /** Real seconds in it, of real watched seconds, and from how many points. */
  secs: number;
  secsOf: number;
  tPts: number;
  /** Games the watched (and timed) points came from. */
  wGames: number;
  tGames: number;
  /** Watched points where only real time says anything (no team moments), of the timed ones. */
  only: number;
}

/** A point a number came from, so it can be checked. */
export interface SeenIn {
  matchId: string;
  label: string;
  point: number;
  video?: string;
  stream?: number;
}

export interface UseRow extends Watched {
  /** Points they were seen in it. */
  seenIn: SeenIn[];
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
  /** Held while everyone on the field was watched. */
  w: Watched;
  /** Tracked points on this layout (with at least one beat). */
  points: number;
  /** Of those, newer points (steps for each player) nobody marked as watched. They can't say who was being followed. */
  unmarked: number;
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
  unknown: { outsNoSpot: number; unnamed: number; noShooter: number; shooterSpot: number };
}

interface Live {
  team: TeamKey;
  player: string;
  x: number;
  y: number;
  alive: boolean;
}

const order = ord;
const sideOf = (p: Point, t: TeamKey): Side => (t === 'A' ? p.sideA : p.sideA === 'left' ? 'right' : 'left');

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
  const card: BunkerCard = { w: blankW(), points: 0, unmarked: 0, used: 0, beats: 0, held: 0, breakout: 0, died: 0, kills: 0, teams: [], players: [], unknown: { outsNoSpot: 0, unnamed: 0, noShooter: 0, shooterSpot: 0 } };
  const teams = new Map<string, UseRow>();
  const players = new Map<string, UseRow>();
  const gamesOf = new Map<Watched, { w: Set<string>; t: Set<string> }>();
  const row = (map: Map<string, UseRow>, key: string, base: () => UseRow) => {
    let r = map.get(key);
    if (!r) map.set(key, (r = base()));
    return r;
  };

  /** This point's say in how long a row's bunker was held. */
  const addTime = (w: Watched, matchId: string, sec: number, of: number) => {
    const g = gamesOf.get(w) ?? { w: new Set<string>(), t: new Set<string>() };
    gamesOf.set(w, g);
    w.only++;
    w.tPts++;
    if (sec) w.wIn++;
    w.secs += sec;
    w.secsOf += of;
    g.t.add(matchId);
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

    /**
     * A point where players have steps of their own (v3.89). What was seen counts the same. Who shot from here counts
     * only when the shooter can't have been anywhere else, and held time only from real, known times.
     */
    const ownPoint = (p: Own, m: Match) => {
      const men = onField(p);
      if (!p.events.length && !men.some((w) => stepsSet(p, w))) return;
      const b = playedOf(p);
      card.points++;
      if (!p.watch?.length) card.unmarked++;
      const seen = { matchId: m.id, label: m.label ?? '', point: m.points.indexOf(p) + 1, video: m.video, stream: p.stream };
      const teamsIn = new Map<TeamKey, boolean>();
      const own = (e: TrackEvent, w: { team: TeamKey; player: string }) => e.team === w.team && e.player === w.player;
      men.forEach((w, i) => {
        const first = b.slots[i].steps.find((s) => isMine(s.x, s.y) && s.beat !== cutShort(p, w));
        if (!first) return;
        const pr = playerRow(w.team, w.player);
        const early = first.beat === 1;
        pr.points++;
        pr.seenIn.push(seen);
        if (early) pr.breakout++;
        if (p.winner === w.team) pr.won++;
        teamsIn.set(w.team, early || !!teamsIn.get(w.team));
      });
      for (const [t, early] of teamsIn) {
        const tr = teamRow(t);
        tr.points++;
        tr.seenIn.push(seen);
        if (early) tr.breakout++;
        if (p.winner === t) tr.won++;
      }
      if (teamsIn.size) card.used++;
      if ([...teamsIn.values()].includes(true)) card.breakout++;
      for (const e of p.events) {
        if (e.kind !== 'out') continue;
        const at = !e.spotUnknown && isMine(e.x, e.y);
        if (e.spotUnknown) card.unknown.outsNoSpot++;
        if (at) {
          card.died++;
          teamRow(e.team).died++;
          playerRow(e.team, e.player).died++;
        }
        const from = e.by && men.some((w) => w.team === e.by!.team && w.player === e.by!.player) ? maybeAt(p, e.by, outTap(p, e)).map(([x, y]) => isMine(x, y)) : [];
        if (e.by && from.length && from.every(Boolean)) {
          card.kills++;
          teamRow(e.by.team).kills++;
          playerRow(e.by.team, e.by.player).kills++;
        } else if (from.some(Boolean)) card.unknown.shooterSpot++;
        else if (!e.by && at) card.unknown.noShooter++;
      }

      const len = lengthOf(p);
      if (len === undefined) return;
      const held = men.map((w) => ({ w, spots: spotsHeld(p, w), out: p.events.some((e) => e.kind === 'out' && own(e, w)) ? aliveFor(p, w) : len }));
      // Between two of these, nobody moves, goes out, or starts being watched.
      const cuts = [...new Set([0, len, ...held.flatMap((h) => [...(h.spots ?? []).map((s) => s.from), h.out ?? 0]), ...(p.watch ?? []).flatMap((s) => [s.from <= 1 ? 0 : s.from, s.until ?? len])])].filter((t) => t >= 0 && t <= len).sort((x, y) => x - y);
      const sums = new Map<Watched, [number, number]>();
      const known = held.every((h) => h.spots && h.out !== undefined);
      cuts.slice(1).forEach((to, i) => {
        const sec = (to - cuts[i]) / 1000;
        const mid = (to + cuts[i]) / 2;
        const now = held.map((h) => {
          const alive = h.out !== undefined && mid < h.out;
          const at = h.spots?.filter((s) => s.from <= mid).at(-1)?.at;
          return { ...h, alive, here: alive && !!at && isMine(...at), seen: watched(p, h.w.team, h.w.player, mid) || everyoneWatched(p, mid) };
        });
        const tick = (row: Watched, here: boolean) => {
          const s = sums.get(row) ?? [0, 0];
          sums.set(row, [s[0] + (here ? sec : 0), s[1] + sec]);
        };
        for (const h of now) if (h.seen && h.spots && h.out !== undefined) tick(playerRow(h.w.team, h.w.player), h.here);
        // A team, or the field, only while everyone still in is watched, and only when everyone's times are known.
        if (!known) return;
        for (const t of ['A', 'B'] as TeamKey[]) {
          const team = now.filter((h) => h.w.team === t && h.alive);
          if (everyoneWatched(p, mid) || (team.length && team.every((h) => h.seen))) tick(teamRow(t), team.some((h) => h.here));
        }
        const all = now.filter((h) => h.alive);
        if (everyoneWatched(p, mid) || (all.length && all.every((h) => h.seen))) tick(card.w, all.some((h) => h.here));
      });
      for (const [row, [sec, of]] of sums) addTime(row, m.id, sec, of);
    };

    for (const p of m.points) {
      if (isOwn(p)) {
        ownPoint(p, m);
        continue;
      }
      const list = beats(p);
      if (!list.length) continue;
      const pointNo = m.points.indexOf(p) + 1;
      const secs = beatSeconds(p, list);
      const len = secs ? undefined : pointSeconds(p);
      // This point's watched beats for each row (player, team, or the whole card), folded in at the end.
      const acc = new Map<Watched, { wb: number; hb: number; sec: number; secOf: number }>();
      const tick = (w: Watched, isWatched: boolean, held: boolean, i: number) => {
        if (!isWatched) return;
        let a = acc.get(w);
        if (!a) acc.set(w, (a = { wb: 0, hb: 0, sec: 0, secOf: 0 }));
        a.wb++;
        if (held) a.hb++;
        if (secs) {
          a.secOf += secs[i];
          if (held) a.sec += secs[i];
        }
      };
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
      for (const [i, { phase, beat }] of list.entries()) {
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
            pr.seenIn.push({ matchId: m.id, label: m.label ?? '', point: pointNo, video: m.video, stream: p.stream });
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
            tr.seenIn.push({ matchId: m.id, label: m.label ?? '', point: pointNo, video: m.video, stream: p.stream });
            if (phase === 0) tr.breakout++;
            if (p.winner === s.team) tr.won++;
          }
        }
        if (here.length) card.held++;
        // Team beats: a beat counts once per team, however many of them are in it.
        new Set(here.map((s) => s.team)).forEach((t) => teamRow(t).beats++);
        // Watched beats: a player when they're watched; a team or the whole field only when everyone alive is.
        const all = everyoneWatched(p, now);
        const alive = [...live.values()].filter((s) => s.alive);
        const w = (s: Live) => all || watched(p, s.team, s.player, now);
        for (const s of live.values()) tick(playerRow(s.team, s.player), w(s), s.alive && here.includes(s), i);
        (['A', 'B'] as TeamKey[]).forEach((t) => {
          const mine = alive.filter((s) => s.team === t);
          tick(teamRow(t), all || (mine.length > 0 && mine.every(w)), here.some((s) => s.team === t), i);
        });
        tick(card.w, all || (alive.length > 0 && alive.every(w)), here.length > 0, i);
      }
      // Fold this point's watched beats in. Seconds come only from a real clock: per beat, or the whole point when
      // it was watched start to end and they held it all of it or none of it. Anything else isn't timed.
      for (const [w, a] of acc) {
        const g = gamesOf.get(w) ?? { w: new Set<string>(), t: new Set<string>() };
        gamesOf.set(w, g);
        w.wPts++;
        w.wOf += a.wb;
        w.wBeats += a.hb;
        if (a.hb) w.wIn++;
        g.w.add(m.id);
        let timed: [number, number] | undefined;
        if (secs) timed = [a.sec, a.secOf];
        else if (len !== undefined && a.wb === list.length && (a.hb === 0 || a.hb === a.wb)) timed = [a.hb ? len : 0, len];
        if (timed) {
          w.secs += timed[0];
          w.secsOf += timed[1];
          w.tPts++;
          g.t.add(m.id);
        }
      }
      if (inPoint.size) card.used++;
      if (reachedEarly) card.breakout++;
    }
  }
  for (const [w, g] of gamesOf) {
    w.wGames = g.w.size;
    w.tGames = g.t.size;
  }
  // Rows with a real held share first, most time in it first; then the rest by how often they were seen in it.
  const share = (r: UseRow) => held(r)?.share ?? -1;
  const byShare = (a: UseRow, b: UseRow) => share(b) - share(a) || b.points - a.points;
  card.teams = [...teams.values()].filter((r) => r.points || r.died || r.kills).sort(byShare);
  const used = [...players.values()].filter((r) => r.points || r.died || r.kills);
  // "I don't know" blanks (?1, ?2) are a different person each point: never a row, only counted as not named.
  card.players = used.filter((r) => !isUnknown(r.playerId ?? '')).sort(byShare);
  card.unknown.unnamed = card.players.filter((r) => r.name === 'Unknown').length + used.filter((r) => isUnknown(r.playerId ?? '')).reduce((n, r) => n + Math.max(1, r.points), 0);

  return card;
}

function blankW(): Watched {
  return { wPts: 0, wIn: 0, wBeats: 0, wOf: 0, secs: 0, secsOf: 0, tPts: 0, wGames: 0, tGames: 0, only: 0 };
}

function blank(teamId: string, team: string): UseRow {
  return { ...blankW(), seenIn: [], teamId, team, points: 0, beats: 0, of: 0, breakout: 0, died: 0, kills: 0, won: 0 };
}

/** "40%", or "–" when nothing was tracked. */
export const pct = (n: number, of: number) => (of > 0 ? Math.round((100 * n) / of) + '%' : '–');

/**
 * Held, as a share of watched time, only once there's enough of it (E3): real seconds when every watched point was
 * timed, else watched beats. Seconds from only some points would lean wrong: a point held part of the way can't be
 * timed from a start and end alone, so it would drop out and leave only the all-or-nothing points.
 * Undefined = not enough data, so no percent is shown.
 */
export function held(w: Watched): { share: number; by: 'time' | 'beats' } | undefined {
  if (w.secsOf > 0 && w.tPts === w.wPts + w.only && enough(w.tPts, w.tGames)) return { share: w.secs / w.secsOf, by: 'time' };
  if (w.wOf > 0 && enough(w.wPts, w.wGames)) return { share: w.wBeats / w.wOf, by: 'beats' };
  return undefined;
}
