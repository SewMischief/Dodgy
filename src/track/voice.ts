// Voice calls: words heard by the phone's own offline model (src/track/listen) matched against a small vocabulary:
// player names and numbers, bunker and zone names, and a few action words. It never guesses: a call that names no
// one, or a name that fits two players, stays plain text for the person to fix.

import type { Phase, TeamKey } from './types';
import { nearNames } from './voiceNames.ts';

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** "number twelve" -> "number 12", "twenty three" -> "23". */
export function wordsToDigits(text: string): string {
  // "four-point" and "X-box" are the clover, and "S one" is snake 1: never player 4 or 1.
  const toks = text.toLowerCase().replace(/[-]/g, ' ').replace(/\b(?:four|4) points?\b/g, 'fourpoint').replace(/\bx box\b/g, 'xbox').split(/\s+/);
  const out: string[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const tens = TENS.indexOf(t);
    if (tens >= 2) {
      const next = ONES.indexOf(toks[i + 1] ?? '');
      if (next >= 1 && next <= 9) {
        out.push(String(tens * 10 + next));
        i++;
      } else out.push(String(tens * 10));
      continue;
    }
    const o = ONES.indexOf(t);
    if (o >= 0) out.push(String(o));
    else if (t === 'won' || t === 'to' || t === 'too' || t === 'for' || t === 'ate') out.push(t); // keep homophones as words
    else out.push(t);
  }
  return out.join(' ').replace(/\bs (?=[1-5]\b)/g, 's');
}

export interface VoicePlayer {
  team: TeamKey;
  player: string;
  number: string;
  name: string;
  alive: boolean;
  /** Which end their team started from this point (picks "snake 1" in their own half). */
  side?: 'left' | 'right';
}

export interface VoicePlace {
  name: string;
  x: number;
  y: number;
  /** The name without its number ("snake" for "snake 2"). */
  base?: string;
  /** Which half it's in (left or right start), or the middle. Unset = anywhere. */
  side?: 'left' | 'right' | 'mid';
  /** Set on another name people say for it ("plus"): the bunker's usual name, for screens. */
  as?: string;
  /** Two bunkers go by this name, and this is usually the one meant. */
  usual?: boolean;
}

/** `half` on a move: the team whose half the bunker is on, when it isn't the player's own ("their snake 1"). */
export type VoiceCommand =
  | { kind: 'out'; who: VoicePlayer; by?: VoicePlayer }
  | { kind: 'penalty'; who: VoicePlayer }
  | { kind: 'move'; who: VoicePlayer; to: VoicePlace; shooting: boolean; fix?: boolean; half?: TeamKey }
  /** Corrections ("Moran wasn't out", "no penalty on 7"): shown for the person to confirm, never applied alone. */
  | { kind: 'notOut'; who: VoicePlayer }
  | { kind: 'noPenalty'; who: VoicePlayer }
  | { kind: 'phase'; phase: Phase }
  | { kind: 'nextBeat' }
  | { kind: 'undo' }
  | { kind: 'shotBy'; by: VoicePlayer }
  | { kind: 'won'; team: TeamKey | 'none' };

const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const has = (text: string, w: string) => new RegExp(`\\b${esc(w)}\\b`).test(text);

/** Which team a call names, by color or by a word of the team's name ("Leverage", "Uprising"). */
function teamSaid(text: string, teamNames: Record<TeamKey, string>): TeamKey | undefined {
  const words = (k: TeamKey) => teamNames[k].toLowerCase().split(/\s+/).filter((w) => w.length >= 5);
  const a = /\bblue\b/.test(text) || has(text, teamNames.A.toLowerCase()) || words('A').some((w) => has(text, w));
  const b = /\borange\b/.test(text) || has(text, teamNames.B.toLowerCase()) || words('B').some((w) => has(text, w));
  return a && !b ? 'A' : b && !a ? 'B' : undefined;
}

interface Found {
  p: VoicePlayer;
  at: number;
}

/** Players mentioned, in the order said, and any name or number that fits more than one player (never picked). */
export function findPlayers(text: string, players: VoicePlayer[], teamNames: Record<TeamKey, string>, placeWords: Set<string> = new Set()): { found: Found[]; unsure: string[] } {
  const found: Found[] = [];
  const unsure: string[] = [];
  const team = teamSaid(text, teamNames);
  for (const m of text.matchAll(/\b(number |#)?(\d{1,3})\b/g)) {
    // "snake 1", "dorito 2", "point 3": a number right after a bunker word or "point" isn't a player's.
    const before = text.slice(0, m.index).trim().split(/\s+/).pop() ?? '';
    if (!m[1] && (placeWords.has(before) || before === 'point' || before === 'moment')) continue;
    // "The 50 brick".
    if (!m[1] && m[2] === '50' && placeWords.has(text.slice(m.index! + m[0].length).trim().split(/\s+/)[0])) continue;
    let cands = players.filter((p) => p.number === m[2]);
    if (team && cands.length > 1) cands = cands.filter((p) => p.team === team);
    if (cands.length === 1) found.push({ p: cands[0], at: m.index ?? 0 });
    else if (cands.length > 1) unsure.push(m[2]);
  }
  const taken = new Set(found.map((f) => f.p));
  // Full names first, then single first or last names that fit exactly one player.
  for (const p of players) {
    const full = p.name.toLowerCase().trim();
    const i = full ? text.search(new RegExp(`\\b${esc(full)}\\b`)) : -1;
    if (i >= 0 && !taken.has(p)) found.push({ p, at: i }), taken.add(p);
  }
  const byWord = new Map<string, VoicePlayer[]>();
  for (const p of players)
    // A single name word that's also a bunker word ("Snake") only counts as part of the full name.
    for (const w of new Set(p.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 3 && !placeWords.has(w)))) byWord.set(w, [...(byWord.get(w) ?? []), p]);
  for (const [w, ps] of byWord) {
    // "Moran's out" (its mark is gone by now), unless someone here is really called that ("Robert" and "Roberts").
    const i = text.search(new RegExp(`\\b${esc(w)}${byWord.has(w + 's') ? '' : 's?'}\\b`));
    if (i < 0) continue;
    const left = team && ps.length > 1 ? ps.filter((p) => p.team === team) : ps;
    if (left.some((p) => taken.has(p))) continue; // already found by full name
    if (left.length === 1) found.push({ p: left[0], at: i }), taken.add(left[0]);
    else unsure.push(w);
  }
  return { found: found.sort((a, b) => a.at - b.at), unsure };
}

export interface Ctx {
  players: VoicePlayer[];
  places: VoicePlace[];
  teamNames: Record<TeamKey, string>;
  /** Which side is "we" ("we won the point"): the Uprising's key, if they're playing. */
  us?: TeamKey;
  /** The player selected while talking, for a call that names no one ("out at the snake"). */
  who?: VoicePlayer;
}

/** One spoken call: what was said, and either what it means or why it stays plain text. */
export interface Call {
  said: string;
  cmds: VoiceCommand[];
  /** "Point 3, ...": the point it's about (1 = first), when said. */
  point?: number;
  /** It named a player (so a call that wasn't understood isn't just talk). */
  named?: boolean;
  /** Names that were only nearly heard, as heard: a suggestion to tick, never added on its own. */
  near?: string[];
  /** The bunker's name could mean another one too (what else it could be): also only a suggestion. */
  maybe?: string;
  /** Set when it isn't understood: the reason, in plain words. */
  why?: string;
}

const placeWords = (ctx: Ctx) => new Set(ctx.places.flatMap((p) => (p.base ?? p.name).split(/\s+/)));

/** Bunker and team words: never a misheard player. */
const notNames = (ctx: Ctx) => new Set([...placeWords(ctx), ...[ctx.teamNames.A, ctx.teamNames.B].flatMap((n) => n.toLowerCase().split(/\s+/)), 'blue', 'orange']);

const other = (k: TeamKey): TeamKey => (k === 'A' ? 'B' : 'A');

/**
 * Whose bunker a call names, from the word right before it: "their snake 1", "our Dorito 2", "Collision's Dorito 3".
 * Unset when nothing says so (then it's the player's own half). `at` is where the bunker's name starts.
 */
function whoseBunker(text: string, ctx: Ctx): { whose: 'own' | 'our' | 'their' | 'far' | TeamKey; at: number } | undefined {
  const names = [...new Set(ctx.places.flatMap((p) => [p.name, wordsToDigits(p.name), p.base ?? p.name]))].sort((a, b) => b.length - a.length).map(esc);
  if (!names.length) return undefined;
  const bunker = `(?=(?:${names.join('|')})\\b)`;
  const find = (words: string) => {
    const m = text.match(new RegExp(`\\b(?:${words}) ${bunker}`));
    return m ? m.index! + m[0].length : -1;
  };
  let at = find('(?:our|their|his|her|its|my) own|his|her|own');
  if (at >= 0) return { whose: 'own', at };
  // "to there snake 1" is "their", misheard.
  at = find('their|theirs|(?:to|into|at) (?:there|theyre)|(?:other|opposing) (?:teams?|sides?)|opponents?|enemys?');
  if (at >= 0) return { whose: 'their', at };
  at = find('other|far|farther|further');
  if (at >= 0) return { whose: 'far', at };
  at = find('our|my');
  if (at >= 0) return { whose: 'our', at };
  for (const k of ['A', 'B'] as const) {
    const full = ctx.teamNames[k].toLowerCase().replace(/[’']/g, '');
    const otherWords = ctx.teamNames[other(k)].toLowerCase().split(/\s+/);
    const words = [full, ...full.split(/\s+/).filter((w) => w.length >= 5 && !otherWords.includes(w)), k === 'A' ? 'blue' : 'orange'].map(esc).join('|');
    // "Collision's Dorito 3", or "to the Collision Dorito 3". Not "12 from Seattle, snake 1": that's who, not where.
    at = find(`(?:${words})s|(?:to|into|in|at|on) (?:the )?(?:${words})`);
    if (at >= 0) return { whose: k, at };
  }
  return undefined;
}

const OUT_WORDS = /\b(out|hit|eliminated|dead|gone|shot|tagged|bounced)\b/;

export function parseVoice(raw: string, ctx: Ctx): Call {
  const said = raw.trim();
  let text = ' ' + wordsToDigits(raw.replace(/[.,!?;:]/g, ' ').replace(/[’']/g, '')).replace(/\s+/g, ' ').trim() + ' ';
  // "Point 3, ..." names the point; its number is never a player's.
  const pm = text.match(/\b(?:in |on )?point (?:number )?(\d{1,2})\b/);
  const point = pm ? Number(pm[1]) : undefined;
  if (pm) text = text.replace(pm[0], ' ').replace(/ +/g, ' ');
  const cmds: VoiceCommand[] = [];
  let named = false;
  let near: string[] | undefined;
  let maybe: string | undefined;
  const done = (why?: string): Call => (why ? { said, cmds: [], why, point, named } : { said, cmds, point, named, near, maybe });
  if (/\b(undo|scratch that)\b/.test(text)) return { said, cmds: [{ kind: 'undo' }], point };
  if (/\bnext (beat|moment)\b/.test(text)) cmds.push({ kind: 'nextBeat' });
  const noPhaseWords = text.replace(/break ?out|close ?out/g, '');
  if (/\bmid ?game\b/.test(text)) cmds.push({ kind: 'phase', phase: 1 });
  else if (/\bclose ?out\b|\bend ?game\b/.test(text)) cmds.push({ kind: 'phase', phase: 2 });
  else if (/\b(break ?out|off the break|on the break|off the horn)\b/.test(text)) cmds.push({ kind: 'phase', phase: 0 });

  const won = text.match(/\b(we|they|\w+) (won|win|took|take|lost|lose) the point\b/) ?? text.match(/\b(we|they) (won|lost)\b/);
  if (won && !/\bshot\b/.test(text)) {
    const winWord = /won|win|took|take/.test(won[2]);
    const t = teamSaid(text, ctx.teamNames);
    let k: TeamKey | undefined = won[1] === 'we' ? ctx.us : won[1] === 'they' ? (ctx.us ? other(ctx.us) : undefined) : t;
    if (k && !winWord) k = other(k);
    if (!k) return done('Which team won?');
    cmds.push({ kind: 'won', team: k });
    return done();
  }

  const { found, unsure } = findPlayers(text, ctx.players, ctx.teamNames, placeWords(ctx));
  const nearly = nearNames(text, ctx.players, found.map((f) => f.at), notNames(ctx)).filter((n) => !found.some((f) => f.p === n.p));
  if (nearly.length) {
    near = nearly.map((n) => n.heard);
    found.push(...nearly);
    found.sort((a, b) => a.at - b.at);
  }
  named = found.length > nearly.length || unsure.length > 0;
  if (unsure.length) return done(`“${unsure[0]}” fits more than one player`);
  const byIdx = text.search(/\b(shot by|by|from)\b/);
  const whos = [...new Set(found.filter((f) => byIdx < 0 || f.at < byIdx).map((f) => f.p))];
  if (whos.length > 1) return done('Two players in one call: split it with a period');
  const whoF = whos[0];
  const by = byIdx >= 0 ? found.find((f) => f.at > byIdx)?.p : undefined;
  const who = whoF ?? ctx.who;

  // Corrections: "Moran wasnt out", "Moran was still alive", "no penalty on 7".
  const NEG = /\b(wasnt|was not|werent|isnt|never|didnt|did not|no|not)\b/;
  if (whoF && NEG.test(text) && (OUT_WORDS.test(noPhaseWords) || /\bstill alive\b|\bback in\b/.test(text)) && !/\bshot by\b/.test(text)) {
    cmds.push({ kind: 'notOut', who: whoF });
    return done();
  }
  if (whoF && /\b(still alive|back in)\b/.test(text)) {
    cmds.push({ kind: 'notOut', who: whoF });
    return done();
  }
  if (whoF && NEG.test(text) && /\b(penalty|flag|flagged)\b/.test(text)) {
    cmds.push({ kind: 'noPenalty', who: whoF });
    return done();
  }

  if (OUT_WORDS.test(noPhaseWords)) {
    // "Moran out", "Moran got shot": the name comes first. "...shot Woodward" could mean Woodward did the shooting.
    const outAt = noPhaseWords.search(OUT_WORDS);
    if (whoF && outAt < (found.find((f) => f.p === whoF)?.at ?? 0)) return done(`Who is out? Say it like “${whoF.name} out”`);
    if (/\bshot by\b/.test(text) && !whoF && by && !/\b(out|hit|eliminated)\b/.test(text)) {
      cmds.push({ kind: 'shotBy', by });
      return done();
    }
    if (!who) return done('Who is out?');
    cmds.push({ kind: 'out', who, by });
    return done();
  }
  if (/\b(penalty|flag|flagged)\b/.test(text)) {
    if (!who) return done('Who got the penalty?');
    cmds.push({ kind: 'penalty', who });
    return done();
  }
  // Longest place name said wins ("snake 1" beats "snake"), in the player's own half or the middle, unless the call
  // says whose bunker it is ("their snake 1").
  const isSaid = (n: string) => text.includes(' ' + wordsToDigits(n) + ' ') || text.includes(' ' + n + ' ');
  // "Holland went to snake 2, not snake 1": only places said before the "not" count.
  const notAt = text.search(/\b(not|instead of)\b/);
  const saidWhose = whoseBunker(notAt >= 0 ? text.slice(0, notAt) + ' ' : text, ctx);
  const before = ' ' + (notAt >= 0 ? text.slice(0, notAt) + ' ' : text).slice(saidWhose?.at ?? 1);
  let half: TeamKey | undefined;
  let unclear = false;
  if (who && saidWhose && saidWhose.whose !== 'own') {
    const w = saidWhose.whose;
    // From our side of the field, an opponent at "their snake 1" could mean theirs or ours: ask, never guess.
    const t = w === 'far' ? other(who.team) : w === 'our' ? ctx.us : w === 'their' ? (ctx.us && who.team !== ctx.us ? undefined : other(who.team)) : w;
    if (!t || !who.side) unclear = true;
    else if (t !== who.team) half = t;
  }
  const side = half ? (who?.side === 'left' ? 'right' : 'left') : who?.side;
  const mine = ctx.places.filter((pl) => !pl.side || !side || pl.side === 'mid' || pl.side === side);
  const placeSaid = (n: string) => before.includes(' ' + wordsToDigits(n) + ' ') || before.includes(' ' + n + ' ');
  const saidPlaces = mine.filter((pl) => placeSaid(pl.name)).sort((a, b) => b.name.length - a.name.length);
  // "Mini brick" with two of them isn't the (big) brick: a longer name that needs a number is asked about.
  const longer = mine.find((pl) => pl.base && pl.base.length > (saidPlaces[0]?.name.length ?? Infinity) && placeSaid(pl.base));
  const same = saidPlaces.filter((pl) => pl.name === saidPlaces[0].name);
  const two = same.some((pl) => pl.x !== same[0].x || pl.y !== same[0].y);
  const place = longer ? undefined : two ? same.find((pl) => pl.usual) : saidPlaces[0];
  const sides = (b: string) => ctx.places.some((pl) => pl.base === 'snake ' + b);
  if (two && !longer && !place) return done(`Which ${same[0].base}? ${sides(same[0].base!) ? `Say snake ${same[0].base} or Dorito ${same[0].base}` : 'There are two on the 50'}`);
  if (place) {
    if (!who) return done(`Who went to ${place.name}?`);
    // "A guy in the snake wedge watching Moran": the player comes before where they went.
    const placeAt = text.search(new RegExp(`\\b(?:${esc(place.name)}|${esc(wordsToDigits(place.name))})\\b`));
    if (whoF && placeAt >= 0 && (found.find((f) => f.p === whoF)?.at ?? 0) > placeAt) return done(`Who went to ${place.as ?? place.name}? Say it like “${whoF.name} to ${place.name}”`);
    if (unclear && place.side !== 'mid') return done(`Whose ${place.name}? Say the team’s name before it`);
    if (two) maybe = `usually the ${place.as ?? place.name}, but could be the ${same.find((pl) => pl !== place)!.as}`;
    else if (saidWhose?.whose === 'far' && place.side !== 'mid') maybe = 'the farther one';
    const fix = notAt >= 0 || /\b(actually|instead|correction|really)\b/.test(text);
    cmds.push({ kind: 'move', who, to: place, shooting: /\b(shooting|firing|laning|lane)\b/.test(text), fix: fix || undefined, half: place.side === 'mid' ? undefined : half });
    return done();
  }
  const which = longer ?? mine.filter((pl) => pl.base && isSaid(pl.base)).sort((a, b) => b.base!.length - a.base!.length)[0];
  if (which) return done(`Which ${which.base}? Say ${which.side === 'mid' && sides(which.base!) ? `snake ${which.base} or Dorito ${which.base}` : `${which.base} 1, 2…`}`);
  if (found.length && !cmds.length) return done('Didn’t catch where or what');
  // Only a part of the point ("mid game") is fine alone; with other words it said something we didn't catch.
  const rest = text.replace(/\b(off|on|in|the|break ?out|break|horn|mid ?game|close ?out|end ?game|next|moment|beat|then|and|after|that)\b/g, '').trim();
  if (cmds.length && rest) return done('Didn’t catch a call');
  return cmds.length ? done() : done('Didn’t catch a call');
}

const PHASE_LEAD = /^(off the (break|horn)|on the break|break ?out|mid ?game|close ?out|end ?game|then|and then|after that|(in |on )?point (number )?\w+)\b|^(actually|correction|wait|sorry|no|oh)\.?$/i;
/** Short add-ons that belong to the call before them. */
const TAIL = /^(shooting|firing|laning|(still )?alive|(on|off) the (break|horn)|in (the )?(breakout|mid ?game|close ?out)|at the \w+( \w+)?|(not|instead of) (the )?[\w ]{1,24})\.?$/i;

/**
 * Splits what was heard into calls, at each sentence end, comma, "and", or "then" ("Holland to the snake and Howe
 * took the Dorito"). A lead-in like "mid game," joins the call after it, and a short tail like ", shooting" joins
 * the call before it. Any other piece that names no player is its own line, so it can't change someone else's call.
 */
export function splitCalls(text: string, ctx: Ctx): string[] {
  const names = (t: string) => findPlayers(' ' + wordsToDigits(t.replace(/[.,!?;:]/g, ' ')) + ' ', ctx.players, ctx.teamNames, placeWords(ctx));
  const nearly = (t: string) => nearNames(' ' + wordsToDigits(t.replace(/[.,!?;:]/g, ' ').replace(/[’']/g, '')).trim() + ' ', ctx.players, [], notNames(ctx)).length > 0;
  const standsAlone = (t: string) => nearly(t) || names(t).found.length > 0 || names(t).unsure.length > 0 || /^(we|they)\b|\b(we|they)\b.*\b(won|lost|win|lose|took|take)\b|\b(won|lost) the point\b|\bnext (moment|beat)\b|\bundo\b/i.test(t);
  // "Ben Challenger, the snake one": a bare name, then what they did.
  const onlyName = (t: string) => {
    let w = ' ' + wordsToDigits(t.toLowerCase().replace(/[.,!?;:]/g, ' ')) + ' ';
    for (const p of ctx.players) for (const part of [p.name.toLowerCase(), ...p.name.toLowerCase().split(/\s+/)]) if (part) w = w.split(' ' + part + ' ').join(' ');
    return !w.replace(/\b(number|#|\d{1,3}|from|on|the|blue|orange)\b/g, '').trim();
  };
  const hasAction = (t: string) => {
    const w = ' ' + wordsToDigits(t.toLowerCase().replace(/[.,!?;:]/g, ' ')) + ' ';
    return OUT_WORDS.test(w) || /\b(penalty|flag)\b/.test(w) || ctx.places.some((pl) => w.includes(' ' + pl.name + ' '));
  };
  const out: string[] = [];
  // "Point 1. Seattle lost the point.": a lead-in said as its own sentence carries into the next one.
  let carry = '';
  // The phone often hears a pause as a comma: "shot by, Holland" is one call.
  for (const sentence of text.replace(/\b(shot by), /gi, '$1 ').split(/(?<=[.!?;])\s+|\n+/)) {
    const pieces = sentence
      .split(/\s*,\s*|\s+(?:and then|and|then)\s+/i)
      .map((x) => x.trim())
      .filter(Boolean);
    const calls: string[] = [];
    let lead = carry;
    carry = '';
    for (const piece of pieces) {
      if (standsAlone(piece)) {
        calls.push((lead ? lead + ', ' : '') + piece);
        lead = '';
      } else if (PHASE_LEAD.test(piece) && !OUT_WORDS.test(piece)) lead = (lead ? lead + ', ' : '') + piece;
      else if (calls.length && (TAIL.test(piece) || (hasAction(piece) && onlyName(calls[calls.length - 1])))) calls[calls.length - 1] += ', ' + piece;
      // Anything else that names no one is its own line (plain text to fix), never glued onto someone's call.
      else calls.push((lead ? lead + ', ' : '') + piece), (lead = '');
    }
    if (lead) {
      if (calls.length) calls[calls.length - 1] += ', ' + lead;
      else carry = lead.replace(/[.!?;]+$/, '');
    }
    out.push(...calls);
  }
  if (carry) out.push(carry);
  return out.map((c) => c.replace(/^[,\s]+|[,\s]+$/g, '')).filter(Boolean);
}

/** Every call in what was heard, in the order said (a phase word applies to the calls after it). */
export function callsFrom(text: string, ctx: Ctx): Call[] {
  return splitCalls(text, ctx).map((c) => parseVoice(c, ctx));
}

/** Words for the model's hint: names that may be said on this field. */
export function hintWords(ctx: Ctx): string[] {
  const places = [...new Set(ctx.places.filter((p) => !p.as).map((p) => p.base ?? p.name))].map((n) => n.replace(/\b\w/g, (c) => c.toUpperCase()));
  return [...ctx.players.map((p) => p.name), ...places, ctx.teamNames.A, ctx.teamNames.B, 'out', 'shot by', 'penalty', 'mid game', 'close out'];
}
