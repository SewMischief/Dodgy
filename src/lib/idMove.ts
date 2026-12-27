// Plan B step 4: permanent Dodgy IDs. This file works out the move without changing anything, so the dry run
// (Your profile › Check the ID move) and the move itself use the same plan, and tests can check it.
//
// - A team's ID is its Library team id. Each tournament team gets `lib` pointing at it; a team the Library
//   doesn't have yet is added to the Library.
// - A player's ID is their Library player id. Each tournament player gets `pid`; a player who isn't on the
//   Library roster any more (an old roster) is kept as a former player, so their notes and stats still line up.
// - Team pages and player notes move from name keys to those IDs. Anything that matches no team is listed and
//   left where it is, never deleted.
import type { LibraryTeam } from '../library/types';
import type { Player, Tournament } from '../track/types';
import { isPro } from '../events/pro.ts';
import { norm } from './names.ts';

export interface TeamFileInfo {
  /** The old name key ("ny xtreme"). */
  key: string;
  /** Player-note keys in the file (player names, lowercased). */
  players: string[];
}

export interface IdInput {
  tours: Tournament[];
  library: LibraryTeam[];
  files: TeamFileInfo[];
  events: Array<{ id: string; name: string; tournamentId?: string }>;
  layouts: Array<{ id: string; name: string; eventId?: string; eventName?: string }>;
}

export interface IdPlan {
  /** Tournament team → Library team. */
  teamLinks: Array<{ tourId: string; teamId: string; lib: string }>;
  /** Library teams to add (teams seen in a tournament the Library doesn't have). */
  newTeams: LibraryTeam[];
  /** Names the Library has twice in one division: linked to the one with the most players, listed to check. */
  twins: Array<{ name: string; division: string; ids: string[]; picked: string }>;
  /** Tournament player → permanent player id. */
  playerLinks: Array<{ tourId: string; teamId: string; playerId: string; pid: string }>;
  /** Former players kept on a Library team (not on its roster now). */
  former: Array<{ lib: string; player: Player }>;
  /** Team pages and notes moving from a name key to a team id. */
  fileMoves: Array<{ from: string; to: string; players: Record<string, string> }>;
  /** Pages whose name matches no team, and player notes whose name matches no player: left as they are. */
  strayFiles: string[];
  strayPlayerNotes: Array<{ team: string; player: string }>;
  /** Copies of an event's name that drifted from the event itself. */
  eventNames: Array<{ kind: 'layout' | 'tournament'; id: string; name: string; has: string; event: string }>;
}

const NUMBERED = /\bd\d|div(ision)?\s*\d/i;

/** Pro teams match Pro teams; Semi-Pro and WNXL keep to their own division. */
const group = (division?: string) => (isPro({ division } as Tournament) ? 'pro' : norm(division ?? ''));

export function planIds(input: IdInput, newId: () => string, now = Date.now()): IdPlan {
  const plan: IdPlan = { teamLinks: [], newTeams: [], twins: [], playerLinks: [], former: [], fileMoves: [], strayFiles: [], strayPlayerNotes: [], eventNames: [] };
  const lib = new Map<string, LibraryTeam[]>();
  const add = (t: LibraryTeam) => {
    const k = group(t.division) + '|' + norm(t.name);
    lib.set(k, [...(lib.get(k) ?? []), t]);
  };
  input.library.forEach(add);
  for (const [, list] of lib) {
    if (list.length < 2) continue;
    const picked = [...list].sort((a, b) => b.players.length - a.players.length)[0];
    plan.twins.push({ name: picked.name, division: picked.division ?? 'Pro X-Ball', ids: list.map((t) => t.id), picked: picked.id });
  }
  const pick = (k: string) => {
    const list = lib.get(k);
    return list && (plan.twins.find((t) => t.ids.includes(list[0].id))?.picked ?? list[0].id);
  };
  const byId = new Map<string, LibraryTeam>();
  for (const t of input.library) byId.set(t.id, { ...t, players: [...t.players, ...(t.former ?? [])] });

  // Teams and players, newest tournament first, so the newest spelling of a former player wins.
  const tours = [...input.tours].sort((a, b) => b.createdAt - a.createdAt);
  for (const tour of tours) {
    // Numbered divisions (Division 2 and so on) stay out of the IDs for now (Goldy, Dec 13): their notes keep names.
    if (NUMBERED.test(tour.division ?? '')) continue;
    for (const team of tour.teams) {
      if (!team.name.trim()) continue;
      const k = (isPro(tour) ? 'pro' : norm(tour.division ?? '')) + '|' + norm(team.name);
      let id = pick(k);
      let fresh: LibraryTeam | undefined;
      if (!id) {
        const t: LibraryTeam = { id: newId(), key: norm(team.name), name: team.name.trim(), division: tour.division || undefined, ours: team.ours || undefined, players: [], updatedAt: now };
        plan.newTeams.push(t);
        fresh = t;
        add(t);
        byId.set(t.id, { ...t, players: [] });
        id = t.id;
      }
      plan.teamLinks.push({ tourId: tour.id, teamId: team.id, lib: id });
      const lt = byId.get(id)!;
      for (const p of team.players) {
        const found = (p.pid && lt.players.find((x) => x.id === p.pid)) || (p.name.trim() ? lt.players.find((x) => norm(x.name) === norm(p.name)) : lt.players.find((x) => !x.name.trim() && x.number === p.number));
        let pid = found?.id;
        if (!pid) {
          // Keeps the tournament's own player id when it's free, so the same old roster always gets the same id.
          pid = lt.players.some((x) => x.id === p.id) ? newId() : p.id;
          const kept = { ...p, id: pid };
          lt.players.push(kept);
          // A team new to the Library takes its newest roster as its roster; anyone else is a former player.
          if (fresh) fresh.players.push(kept);
          else plan.former.push({ lib: id, player: kept });
        }
        plan.playerLinks.push({ tourId: tour.id, teamId: team.id, playerId: p.id, pid });
      }
    }
  }

  // Team pages and player notes: from the name key to the team id.
  for (const f of input.files) {
    const id = pick('pro|' + f.key) ?? [...lib.entries()].find(([k]) => k.endsWith('|' + f.key))?.[1][0]?.id;
    if (!id) {
      plan.strayFiles.push(f.key);
      continue;
    }
    const lt = byId.get(id)!;
    const players: Record<string, string> = {};
    for (const name of f.players) {
      const p = lt.players.find((x) => norm(x.name) === name);
      if (p) players[name] = p.id;
      else plan.strayPlayerNotes.push({ team: lt.name, player: name });
    }
    plan.fileMoves.push({ from: f.key, to: id, players });
  }

  // The event's name lives only on the event: list the copies that drifted.
  const events = new Map(input.events.map((e) => [e.id, e]));
  for (const l of input.layouts) {
    const e = l.eventId ? events.get(l.eventId) : undefined;
    if (e && (l.eventName ?? '') !== e.name) plan.eventNames.push({ kind: 'layout', id: l.id, name: l.name, has: l.eventName ?? '', event: e.name });
  }
  for (const e of input.events) {
    const t = e.tournamentId ? input.tours.find((x) => x.id === e.tournamentId) : undefined;
    if (t && (t.event ?? '') !== e.name) plan.eventNames.push({ kind: 'tournament', id: t.id, name: t.name, has: t.event ?? '', event: e.name });
  }
  return plan;
}

/** The dry run in plain words, short enough to read on a phone and paste into a chat. */
export function idReport(p: IdPlan): string[] {
  const libTeams = new Set(p.teamLinks.map((l) => l.lib)).size;
  const people = new Set(p.playerLinks.map((l) => l.pid)).size;
  const notes = p.fileMoves.reduce((s, f) => s + Object.keys(f.players).length, 0);
  const list = (xs: string[], max = 8) => (xs.length > max ? `${xs.slice(0, max).join(', ')}, and ${xs.length - max} more` : xs.join(', '));
  const out = [
    `Teams: ${p.teamLinks.length} tournament entries link to ${libTeams} Library teams.` + (p.newTeams.length ? ` ${p.newTeams.length} would be added to the Library: ${list(p.newTeams.map((t) => t.name))}.` : ' None are new.'),
    `Players: ${p.playerLinks.length} roster spots link to ${people} people.` + (p.former.length ? ` ${p.former.length} from old rosters would be kept as former players.` : ''),
    `Team pages: ${p.fileMoves.length} move to their team's ID, with ${notes} players' notes.`,
  ];
  if (p.strayFiles.length) out.push(`Left as they are (no team by that name): ${list(p.strayFiles)}.`);
  if (p.strayPlayerNotes.length) out.push(`Player notes left as they are (no player by that name): ${list(p.strayPlayerNotes.map((s) => `${s.player} (${s.team})`))}.`);
  if (p.twins.length) out.push(`To check: the Library has these twice: ${list(p.twins.map((t) => `${t.name} (${t.division})`))}. The one with more players would be used.`);
  if (p.eventNames.length) out.push(`Event names that drifted: ${list(p.eventNames.map((e) => `${e.name}: "${e.has || 'none'}" should be "${e.event}"`))}.`);
  out.push('Nothing was changed.');
  return out;
}

export interface IdFiles {
  [key: string]: { key: string; players?: Record<string, { notes: unknown[] }>; [k: string]: unknown };
}

/**
 * The move itself, worked out in memory from the plan: new tournaments, Library, team pages, and event-name fixes.
 * The caller writes them only after a safety copy is saved. Nothing here is lost: notes that match no player stay
 * under their name in the moved page, and pages that match no team are left alone.
 */
export function applyPlan(
  plan: IdPlan,
  now: { tours: Tournament[]; library: LibraryTeam[]; files: IdFiles; events: Array<{ id: string; name: string; tournamentId?: string }> },
) {
  const link = new Map(plan.teamLinks.map((l) => [l.tourId + '|' + l.teamId, l.lib]));
  const pids = new Map(plan.playerLinks.map((l) => [l.tourId + '|' + l.teamId + '|' + l.playerId, l.pid]));
  const eventOf = new Map(now.events.filter((e) => e.tournamentId).map((e) => [e.tournamentId!, e.name]));
  const tours = now.tours.map((t) => ({
    ...t,
    event: plan.eventNames.some((e) => e.kind === 'tournament' && e.id === t.id) ? eventOf.get(t.id) : t.event,
    teams: t.teams.map((tm) => {
      const lib = link.get(t.id + '|' + tm.id);
      if (!lib) return tm;
      return { ...tm, lib, players: tm.players.map((p) => ({ ...p, pid: pids.get(t.id + '|' + tm.id + '|' + p.id) ?? p.pid })) };
    }),
  }));
  const former = new Map<string, Player[]>();
  for (const f of plan.former) former.set(f.lib, [...(former.get(f.lib) ?? []), f.player]);
  const withFormer = (t: LibraryTeam) => {
    const add = (former.get(t.id) ?? []).filter((p) => !(t.former ?? []).some((x) => x.id === p.id));
    return add.length ? { ...t, former: [...(t.former ?? []), ...add] } : t;
  };
  const library = [...now.library, ...plan.newTeams.filter((t) => !now.library.some((x) => x.id === t.id))].map(withFormer);
  const write: IdFiles = {};
  const drop: string[] = [];
  for (const m of plan.fileMoves) {
    const old = now.files[m.from];
    if (!old) continue;
    const to = 'id:' + m.to;
    const players: Record<string, { notes: unknown[] }> = {};
    for (const [name, v] of Object.entries(old.players ?? {})) {
      const k = m.players[name] ? 'id:' + m.players[name] : name;
      players[k] = { notes: [...(players[k]?.notes ?? []), ...v.notes] };
    }
    // Two spellings of one team both had a page: one page with every note from both.
    const there = write[to] ?? now.files[to];
    if (there) for (const [k, v] of Object.entries(there.players ?? {})) players[k] = { notes: [...v.notes, ...(players[k]?.notes ?? [])] };
    write[to] = there ? { ...old, ...there, key: to, notes: [...((there.notes as unknown[]) ?? []), ...((old.notes as unknown[]) ?? [])], players } : { ...old, key: to, players };
    drop.push(m.from);
  }
  const layoutNames = plan.eventNames.filter((e) => e.kind === 'layout').map((e) => ({ id: e.id, name: e.event }));
  return { tours, library, write, drop, layoutNames };
}
