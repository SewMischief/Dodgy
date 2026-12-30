// Voice calls: words heard by the phone's own offline model (src/track/listen) matched against a small vocabulary:
// player names and numbers, bunker and zone names, and a few action words. It never guesses: a call that names no
// one, or a name that fits two players, stays plain text for the person to fix.

import type { Fact, PenaltyLevel, Phase, TeamKey } from './types';
import { nearNames } from './voiceNames.ts';
import { ABLE, aboutThem, type Doubt, doubtIn, doubtOfAll, doubtThere, leadOf, noCounts, NO_POINT, NOT_IT, outWord, short, STILL_IN, WAVED_OFF } from './voiceSure.ts';
import { plainOuts, takeFacts, THEN_OUT, TRADE, whoGotShot } from './voiceWords.ts';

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
  /** A name the scout added on this device. */
  own?: boolean;
}

/** `half` on a move: the team whose half the bunker is on, when it isn't the player's own ("their snake 1"). */
export type VoiceCommand =
  | { kind: 'out'; who: VoicePlayer; by?: VoicePlayer }
  | { kind: 'penalty'; who: VoicePlayer; level?: PenaltyLevel }
  | { kind: 'fact'; who: VoicePlayer; fact: Fact }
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

const otherTeam = (k: TeamKey): TeamKey => (k === 'A' ? 'B' : 'A');

/** What a team goes by: its name, each word that's only in its name ("Leverage", "Heat"), and its color. */
function teamCalled(k: TeamKey, teamNames: Record<TeamKey, string>): string[] {
  const [mine, theirs] = [teamNames[k], teamNames[otherTeam(k)]].map((n) => said(n).split(/\s+/));
  return [mine.join(' '), ...mine.filter((w) => w.length >= 4 && w !== 'team' && !theirs.includes(w)), k === 'A' ? 'blue' : 'orange'];
}

/** Which team a call names ("Leverage", "Uprising"). */
function teamSaid(text: string, teamNames: Record<TeamKey, string>): TeamKey | undefined {
  const [a, b] = (['A', 'B'] as const).map((k) => teamCalled(k, teamNames).some((w) => has(text, w)));
  return a && !b ? 'A' : b && !a ? 'B' : undefined;
}

interface Found {
  p: VoicePlayer;
  at: number;
  /** How long it is, as heard. */
  len: number;
  /** Only a small number, with no "number" or team before it: it may be how many ("two out"). */
  bare?: boolean;
}

/** A name the way a call has it: "D'Acquisto" is "dacquisto". */
const said = (name: string) => name.toLowerCase().replace(/[’']/g, '');
/** All of it, with no quotes or dashes either: 'Noel "Big Cat" Grey-Webb' is "noel big cat grey webb". */
const allSaid = (name: string) => said(name).replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** Takes the marks out of a call: "Moran's out" is Moran, but "Morans out" is only nearly his name. */
function noMarks(text: string, players: VoicePlayer[]): string {
  const names = new Set(players.flatMap((p) => said(p.name).split(/\s+/)));
  return text.replace(/[’'](?!s\b)/g, '').replace(/([^\s’']+)[’']s\b/g, (all, w: string) => (names.has(w.toLowerCase()) ? w : all)).replace(/[’']/g, '');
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
    const bare = !m[1] && !team && Number(m[2]) <= 5 && !cands.some((p) => said(p.name).split(/\s+/).some((w) => w && has(text, w)));
    if (cands.length === 1) found.push({ p: cands[0], at: m.index ?? 0, len: m[0].length, bare });
    else if (cands.length > 1) unsure.push(m[2]);
  }
  const taken = new Set(found.map((f) => f.p));
  // Full names first, then single first or last names that fit exactly one player.
  for (const p of players) {
    const full = allSaid(p.name);
    const i = full ? text.search(new RegExp(`\\b${esc(full)}\\b`)) : -1;
    if (i >= 0 && !taken.has(p)) found.push({ p, at: i, len: full.length }), taken.add(p);
  }
  const byWord = new Map<string, VoicePlayer[]>();
  for (const p of players)
    // A single name word that's also a bunker word ("Snake") only counts as part of the full name.
    for (const w of new Set(said(p.name).split(/\s+/).filter((w) => w.length >= 3 && !placeWords.has(w)))) byWord.set(w, [...(byWord.get(w) ?? []), p]);
  for (const [w, ps] of byWord) {
    const i = text.search(new RegExp(`\\b${esc(w)}\\b`));
    if (i < 0) continue;
    const left = team && ps.length > 1 ? ps.filter((p) => p.team === team) : ps;
    if (left.some((p) => taken.has(p))) continue; // already found by full name
    if (left.length === 1) found.push({ p: left[0], at: i, len: w.length }), taken.add(left[0]);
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
  /** It says that something didn't happen, or may not have: only talk, with nothing in it to fix. */
  talk?: boolean;
  /** It's about someone, or may be: calls after it that name no one aren't about the picked player. */
  other?: boolean;
}

/** What the bunkers of a layout go by, worked out once: a talk is read many times over. */
const called = new WeakMap<VoicePlace[], { words: Set<string>; names?: RegExp }>();
function calledIn({ places }: Ctx) {
  const have = called.get(places);
  if (have) return have;
  const names = [...new Set(places.flatMap((p) => [p.name, wordsToDigits(p.name), p.base ?? p.name]))].sort((a, b) => b.length - a.length).map(esc);
  const made = { words: new Set(places.flatMap((p) => (p.base ?? p.name).split(/\s+/))), names: names.length ? new RegExp(`\\b(?:${names.join('|')})\\b`, 'g') : undefined };
  called.set(places, made);
  return made;
}
const placeWords = (ctx: Ctx) => calledIn(ctx).words;

/** Bunker and team words: never a misheard player. */
const notNames = (ctx: Ctx) => new Set([...placeWords(ctx), ...[ctx.teamNames.A, ctx.teamNames.B].flatMap((n) => n.toLowerCase().split(/\s+/)), 'blue', 'orange']);

/** Bunkers a call names, in the order said, each with whose it is when the words right before it say so. */
interface Mention {
  at: number;
  name: string;
  whose?: 'own' | 'our' | 'their' | 'far' | TeamKey;
}

/** "their snake 1", "our Dorito 2", "Collision's Dorito 3". No `whose` means the player's own half. */
function mentions(text: string, ctx: Ctx): Mention[] {
  const { names } = calledIn(ctx);
  const at = names ? [...text.matchAll(names)] : [];
  if (!at.length) return [];
  const team = (k: TeamKey) => teamCalled(k, ctx.teamNames).map(esc).join('|');
  const says: Array<[NonNullable<Mention['whose']>, RegExp]> = [
    ['own', /\b(?:(?:our|their|his|her|its|my) own|his|her|own) $/],
    // "to there snake 1" is "their", misheard.
    ['their', /\b(?:theirs?|(?:to|into|at) (?:there|theyre)|(?:other|opposing) (?:teams?|sides?)|opponents?|enemys?) $/],
    ['far', /\b(?:other|far|farther|further) $/],
    ['our', /\b(?:our|my) $/],
    // "Collision's Dorito 3", or "to the Collision Dorito 3". Not "12 from Seattle, snake 1": that's who, not where.
    ...(['A', 'B'] as const).map((k): [TeamKey, RegExp] => [k, new RegExp(`\\b(?:(?:${team(k)})s|(?:to|into|in|at|on) (?:the )?(?:${team(k)})) $`)]),
  ];
  return at.map((m) => {
    const lead = text.slice(0, m.index);
    return { at: m.index, name: m[0], whose: says.find(([, re]) => re.test(lead))?.[0] };
  });
}

/** When, not what. */
const WHEN = /\b(?:(?:off|on|at|in|from|during|out of) the (?:break(?: ?out)?|horn|buzzer|start|gate|box|mid ?game|close ?out)|mid ?game|close ?out|end ?game|break ?out|next (?:moment|beat))\b/g;

/** A call in signs, for voiceSure.ts: names swapped for @ (a player), # (a bunker, with "the" or "their"), or & (a team), and as long as before. */
function signsOf(text: string, ctx: Ctx, found = findPlayers(text, ctx.players, ctx.teamNames, placeWords(ctx)).found, places = mentions(text, ctx)): string {
  const as = (sign: string) => (all: string) => sign.repeat(all.length);
  let m = text;
  const put = (at: number, len: number, sign: string) => (m = m.slice(0, at) + sign.repeat(len) + m.slice(at + len));
  const teams = (['A', 'B'] as const).flatMap((k) => teamCalled(k, ctx.teamNames)).map(esc).join('|');
  const whose = (more = '') => new RegExp(`(?<= )(?:(?:the|that|this|theirs?|there|theyre|our|his|her|its|my|own|other|far|farther|further|opposing|teams?|sides?|opponents?|enemys?${more}) )*$`);
  for (const p of places) {
    // "The snake 1 shot" is one to take, so its "the" stays for voiceSure.ts to see.
    const shot = /^ (?:shots?|hits?) /.test(text.slice(p.at + p.name.length));
    const lead = shot ? 0 : (text.slice(0, p.at).match(whose(p.whose === 'A' || p.whose === 'B' ? `|(?:${teams})s?` : ''))?.[0].length ?? 0);
    put(p.at - lead, lead + p.name.length, '#');
  }
  for (const f of found) put(f.at, f.len, '@');
  // "Holland number 7", found by the number. "Will" and "Drew" say something else when they aren't next to the rest of the name.
  const names = found.flatMap((f) => [allSaid(f.p.name), ...said(f.p.name).split(/\s+/).filter((w) => w.length > 2 && !/^(?:will|may|hope|drew|out|shot)$/.test(w))]).filter(Boolean).map(esc);
  if (names.length) m = m.replace(new RegExp(`\\b(?:${names.join('|')})\\b`, 'g'), as('@'));
  return m.replace(new RegExp(`\\b(?:(?:from|for|of|on|with) )?(?:the )?(?:${teams})s?\\b`, 'g'), as('&')).replace(WHEN, as(' '));
}

/** 12 as it may be heard: "12" or "twelve", "22" or "twenty-two". */
const numberAs = (w: string) => {
  const n = Number(w);
  if (n >= 100) return w;
  const words = n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `[\\s-]+${ONES[n % 10]}` : '');
  return `(?:${w}|${words})`;
};
/** Finds a name in what was heard: with or without marks, accents, and hyphens, and "2" or "two". */
const heardAs = (name: string) =>
  wordsToDigits(name)
    .split(/\s+/)
    .map((w) => (/^\d+$/.test(w) ? numberAs(w) : [...w].map((ch) => esc(ch) + "\\p{M}*['’]?").join('')))
    .join('[\\s-]+');
/** Words Scout listens for. A bunker called only by them ("Dead", "Back", "Got shot") counts just after "to the" or the like. */
const CALL_WORD = new RegExp(
  `^(?:${[
    'out|hit|eliminated|elimd|elimmed|elims?|dead|gone|shot|tagged|bounced|clipped|clips|killed|kills?|gd|gs|bunkered|bunkers|breaks|trades?|traded|trading|penalty|flag|flagged',
    'undo|scratch|next|moment|beat|mid|midgame|game|end|endgame|close|closeout|break|breakout|horn|point|won|win|wins|lost|lose|loses|took|take',
    'soup|barrel|clean|checked|inspected|refs?|called|pulled|top|wire|highway|shoots|shooting|shoot|fires|firing|laning|lane|ball|paint|run|runs|ran|running',
    'still|alive|back|actually|instead|correction|really|wait|sorry|maybe|almost|nearly|probably|never|not|no|didnt|wasnt|isnt',
    'the|a|by|and|then|after|that|this|it|in|on|off|of|over|from|to|with|for|is|was|were|are|got|gets|get|has|had|been|being|he|she|him|her|they|them|we|us|number|blue|orange',
  ].join('|')})$`,
);
/** Scout's own phrases: a one-word name inside one isn't the bunker, so "Mid" stays in "mid game", and "Back" in "back in". */
const OWN_PHRASES = [
  'mid[\\s-]?game', 'end[\\s-]?game', 'close[\\s-]?out', 'break[\\s-]?out', '(?:off|on) the (?:break|horn)', 'back in', 'still (?:alive|in)', 'next (?:moment|beat)', 'scratch that',
  'point (?:number )?(?:\\d+|' + ONES.concat(TENS.filter(Boolean)).join('|') + ')', '(?:won|win|wins|took|take|lost|lose|loses) the point', 'bc (?:alpha|home)',
];
/** A place comes next. */
const TO_PLACE = /\b(?:(?:to|at|into|behind|from) (?:(?:the|their|our|his|her) )?|in (?:the|their|our) )$/i;

/**
 * A scout's own name can be anything, like "Dead box" or "Salt and Pepper", so each one is swapped for a made-up word
 * before the call is read. Otherwise "Holland to the dead box" would put Holland out.
 */
function coverOwn(ctx: Ctx) {
  const people = new Set(ctx.players.flatMap((p) => [p.number, ...said(p.name).split(/\s+/)]));
  // Named after a player, or just a number: it stays as it is, and the call asks when it isn't clear.
  const names = [...new Set(ctx.places.filter((p) => p.own).map((p) => p.name))].filter((n) => !wordsToDigits(n).split(' ').every((w) => people.has(w) || /^\d+$/.test(w)));
  if (!names.length) return undefined;
  const word = new Map(names.map((n, i) => [n, 'zq' + [...String(i)].map((d) => 'bcdfghjklm'[Number(d)]).join('') + 'qz']));
  const real = new Map<VoicePlace, VoicePlace>();
  const places = ctx.places.map((p) => {
    const w = p.own && word.get(p.name);
    if (!w) return p;
    const q = { ...p, name: w, base: w, own: undefined };
    real.set(q, p);
    return q;
  });
  // The longest name wins: "yellow tower" isn't the scout's own "tower".
  const usual = [...new Set(ctx.places.filter((p) => !p.own).flatMap((p) => [p.name, p.base ?? p.name]))].filter((n) => names.some((o) => n !== o && ` ${n} `.includes(` ${o} `)));
  const teams = [ctx.teamNames.A, ctx.teamNames.B].map((t) => said(t));
  const teamWords = new Set(teams.flatMap((t) => t.split(/\s+/)));
  const callWords = (n: string) => n.split(' ').every((x) => CALL_WORD.test(x) || teamWords.has(x));
  const all = [...names, ...usual].sort((a, b) => b.length - a.length);
  // Longer names first, then Scout's phrases and the teams, then names of one word.
  const look: Array<{ re: string; name?: string }> = [
    ...all.filter((n) => n.includes(' ')).map((name) => ({ re: heardAs(name), name })),
    ...[...teams.filter(Boolean).map(heardAs), ...OWN_PHRASES].map((re) => ({ re })),
    ...all.filter((n) => !n.includes(' ')).map((name) => ({ re: heardAs(name), name })),
  ];
  const find = new RegExp(`(?<![\\p{L}\\p{N}])(?:${look.map((l) => `(${l.re})`).join('|')})(?![\\p{L}\\p{N}\\p{M}])`, 'giu');
  const heard = new Map<string, string[]>();
  return {
    ctx: { ...ctx, places },
    real,
    hide: (t: string) =>
      t.normalize('NFD').replace(find, (m: string, ...rest: unknown[]) => {
        const { name } = look[rest.findIndex((g) => g !== undefined)];
        const w = name && word.get(name);
        const before = (rest[look.length + 1] as string).slice(0, rest[look.length] as number);
        if (!w || (callWords(name) && !TO_PLACE.test(before))) return m;
        heard.set(w, [...(heard.get(w) ?? []), m.normalize('NFC')]);
        return w;
      }).normalize('NFC'),
    /** Puts the names back as they were heard, in order. */
    show: (t: string) => [...word].reduce((s, [n, w]) => s.replace(new RegExp(w, 'gi'), () => (heard.get(w)?.length ? (heard.get(w)!.length > 1 ? heard.get(w)!.shift()! : heard.get(w)![0]) : n)), t),
  };
}

/** "One out" may be player 1, or how many. */
const numberSaid = (p: VoicePlayer) => `only if you meant number ${p.number}`;

/** All that can come before a bare "shot by Holland" that adds to the out before it. */
const SHOT_LEAD = /\b(?:and|then|and then|so|he|she|they|it|that|was|were|is|got|gets|actually|great|nice|good|off the (?:break|horn)|on the break|break ?out|mid ?game|close ?out|end ?game)\b/g;

const OUT_WORDS = /\b(out|hit|eliminated|elimd|elimmed|dead|gone|shot|tagged|bounced|clipped|killed)\b/;

/** A call as it's read: lower case, no punctuation or marks, numbers as digits, and a space at each end. */
const plainText = (t: string, ctx: Ctx) => {
  const typed = t.toLowerCase().replace(/\b\d{1,2}:\d\d\b/g, ' ').replace(/#\s*(?=\d)/g, 'number ').replace(/@/g, ' at ').replace(/&/g, ' and ').replace(ABLE, 'could');
  const words = noMarks(typed.replace(/[^\p{L}\p{M}\p{N}’']/gu, ' '), ctx.players).replace(/\s+/g, ' ').replace(/\bbrake(?=s?\b|out\b)/g, 'break');
  return ` ${wordsToDigits(noCounts(words, placeWords(ctx)).trim())} `.replace(/ +/g, ' ');
};

/** "Point 3, ...": which point it's about. Not "we won the point 3 to 2". */
const POINT = /(?<!\b(?:the|a|this|that|last|next|first|each|every|match|game) )(?:\b(?:in|on|for) )?\bpoint (?:number )?(\d{1,2})\b/;
/** The point a line names (1 = first), if it does. */
export const pointSaid = (line: string): number | undefined => Number(wordsToDigits(line.replace(/[.,!?;:]/g, ' ')).match(POINT)?.[1]) || undefined;

/** Said to take back what came right before. "No" only by itself or before "he": not "no doubt" or "no penalty". */
const NO_WAIT = [
  String.raw`no(?:pe)?(?=\W*$|\s*[,.!?;]|\s+(?:wait|no|way(?! (?:back|out|in|to|around|through|for)\b)|sorry|scratch|actually|he|she|it|they|that|not|make|my|i|we)\b)(?: way(?=\W*$|\s*[,.!?;]|\s+(?:he|she|it|they)\b))?`,
  'nah|sorry|oops|whoops|my (?:bad|mistake|fault)|(?:scratch|strike|cancel|delete|forget) (?:that|it)|undo(?: (?:that|it))?|take (?:that|it) back|never ?mind|i mean|i meant|correction|excuse me',
  String.raw`(?<!\b(?:to|not|can|could|will|did|\w+n['’]?t) )make that|or (?:was|is) (?:it|that)|or maybe|actually (?:no\b|(?:it|that)(?:['’]?s| was| is)(?= ))|(?:it|that)(?:['’]?s| was| is) (?:wrong|not (?:right|true))`,
  String.raw`(?<!\b(?:the|an?|some) )wrong (?:guy|player|person|kid|one|name|number|team|side|point)|(?:(?:i['’]?m )?(?:just |only )|i['’]?m |(?<!\b(?:just|only|m) ))(?:kidding|joking)|i was wrong(?: about (?:that|it|him|her))?`,
].join('|');
/** These only do when the same thing is said again after them: "Holland out, wait, Howe out". */
const HOLD_ON = String.raw`(?<!\b(?:to|will|would|should|must|can|could|had|let|and) )(?:wait|hold on|hang on|hold up)|actually`;
const CUE = String.raw`(?:(?:${NO_WAIT}|${HOLD_ON})(?![\w’'])[\s,.!;]*)+`;
const CUE_FIRST = new RegExp(String.raw`^\W*(?:(?:and|but|oh|um|uh|so|well)\b\W*)*${CUE}`, 'i');
const TAKES_BACK = new RegExp(String.raw`\b(?:${NO_WAIT})(?![\w’'])`, 'i');

/** "No Holland is still in": the name and what he did come right after. */
const NO_NAME = /(?<=^|[.!?;…,]\s*|\b(?:and|but) )(no) ((?:\p{L}[\p{L}’'-]*)(?: \p{L}[\p{L}’'-]*)??) (?=(?:is|was|isn|wasn|got|gets|went|goes|made|makes|ran|runs|has|had|did|didn|took|takes|bumped|moved|stayed|stays|came|comes|left|never|still|just|actually)\b)/giu;

/** What a call is about: an out, a run, a penalty, or who won. */
const kindOf = (c: Call) => (c.why ? undefined : c.cmds.find((q) => q.kind !== 'phase' && q.kind !== 'nextBeat' && q.kind !== 'undo')?.kind);

const NOT_HIM = /^\W*(?:(?:and|but|no|nope|oh)\W+)*not\b/i;
/** Who "not Holland" is, when that's all it says. */
function notHim(t: string, ctx: Ctx): VoicePlayer | undefined {
  if (!NOT_HIM.test(t)) return;
  const name = plainText(t.replace(NOT_HIM, ''), ctx);
  const f = findPlayers(name, ctx.players, ctx.teamNames, placeWords(ctx)).found[0];
  return f && !(name.slice(0, f.at) + name.slice(f.at + f.len)).trim() ? f.p : undefined;
}

/** "Holland out, no wait, he's still in", "Holland to snake 1, I mean snake 2": it was taken back, or said again. */
function takenBack(raw: string, ctx: Ctx): Call | undefined {
  const cue = [...raw.matchAll(new RegExp(String.raw`(?<=[^\s,.!?;][\s,.!?;]+)${CUE}`, 'gi'))].pop();
  if (!cue) {
    // "Holland out. Not Holland."
    const at = raw.search(/(?<=[.!?;…,]\s+)\S[^.!?;…,]*\W*$/);
    const p = at > 0 && notHim(raw.slice(at), ctx);
    const c = p && parseCall(raw.slice(0, at), ctx);
    return c && kindOf(c) && c.cmds.some((q) => 'who' in q && q.who === p) ? { ...c, cmds: [], near: undefined, maybe: undefined, why: 'You took it back', talk: true } : undefined;
  }
  const a = parseCall(raw.slice(0, cue.index), ctx);
  const first = kindOf(a);
  if (!first) return;
  const rest = raw.slice(cue.index + cue[0].length);
  if (!rest.trim()) return TAKES_BACK.test(cue[0]) || !/^\W*actually\W*$/i.test(cue[0]) ? { ...a, cmds: [], near: undefined, maybe: undefined, why: 'You took it back', talk: true } : undefined;
  const whoFirst = a.cmds.find((q) => 'who' in q);
  const b = parseCall(rest, { ...ctx, who: whoFirst && 'who' in whoFirst ? whoFirst.who : undefined });
  const then = kindOf(b);
  if (then && (b.named || then === first || then === 'out' || then === 'notOut' || then === 'noPenalty')) return { ...b, named: a.named || b.named, point: b.point ?? a.point, other: a.other };
  return { ...a, cmds: [], near: undefined, maybe: undefined, why: 'You took it back', talk: true };
}

export function parseVoice(raw: string, ctx: Ctx): Call {
  const cover = coverOwn(ctx);
  if (!cover) return parseCall(raw, ctx);
  const c = parseCall(cover.hide(raw), cover.ctx);
  return {
    ...c,
    said: raw.trim(),
    why: c.why && cover.show(c.why),
    maybe: c.maybe && cover.show(c.maybe),
    cmds: c.cmds.map((m) => (m.kind === 'move' ? { ...m, to: cover.real.get(m.to) ?? m.to } : m)),
  };
}

function parseCall(raw: string, ctx: Ctx): Call {
  const said = raw.trim();
  const back = takenBack(said, ctx);
  if (back) return { ...back, said };
  // "No, Holland is out" is only how it starts.
  const start = raw.replace(/^\W*(?:(?:no|nope|nah|oh|sorry|wait|well|yeah|ok|okay|um|uh)\s*[,.!;]\s*)+/i, '');
  let text = plainText(start.replace(/,\s*out\b(?! (?:of|to|wide|there|here)\b)/gi, ', called out'), ctx);
  // "Point 3, ..." names the point; its number is never a player's.
  const pm = text.match(POINT);
  const point = pm ? Number(pm[1]) : undefined;
  text = text.replace(pm ? pm[0] : /^ (?:(?:in|on|for) )?this point(?= )/, ' ').replace(/ +/g, ' ');
  text = plainOuts(text.replace(/\b(snake|dorito) side (?=\w)/g, '$1 ')); // "the snake side brick"
  const { facts, rest: noFacts } = takeFacts(text);
  text = noFacts;
  const cmds: VoiceCommand[] = [];
  const { found, unsure } = findPlayers(text, ctx.players, ctx.teamNames, placeWords(ctx));
  const nearly = nearNames(text, ctx.players, found.map((f) => f.at), notNames(ctx)).filter((n) => !found.some((f) => f.p === n.p));
  let near: string[] | undefined;
  if (nearly.length) {
    near = nearly.map((n) => n.heard);
    found.push(...nearly.map((n) => ({ ...n, len: n.heard.length })));
    found.sort((a, b) => a.at - b.at);
  }
  const named = found.length > nearly.length || unsure.length > 0;
  const places = mentions(text, ctx);
  const m = signsOf(text, ctx, found, places);
  const other = named || !!near || !aboutThem(m) || undefined;
  let maybe: string | undefined;
  const done = (why?: string): Call => (why ? { said, cmds: [], why, point, named, other } : { said, cmds, point, named, near, maybe, other });
  /** Why it stays words. `who`: what to ask when it's about someone else. */
  const words = (d: Doubt, who: string): Call => (d === 'who' ? done(who) : { ...done(d === 'not' ? 'It didn’t happen' : 'Not sure it happened'), talk: true });
  /** Said for sure, or a word Scout doesn't know asks. */
  const plain = (d: Doubt | undefined): d is undefined | { word: string } => {
    if (typeof d === 'string') return false;
    if (d) maybe ??= `not sure about “${d.word}”`;
    return true;
  };

  if (/\b(undo|scratch that)\b/.test(text)) return { said, cmds: [{ kind: 'undo' }], point };
  if (/\bnext (beat|moment)\b/.test(text)) cmds.push({ kind: 'nextBeat' });
  if (/\bmid ?game\b/.test(text)) cmds.push({ kind: 'phase', phase: 1 });
  else if (/\bclose ?out\b|\bend ?game\b/.test(text)) cmds.push({ kind: 'phase', phase: 2 });
  else if (/\b(break ?out|off the break|on the break|off the horn)\b/.test(text)) cmds.push({ kind: 'phase', phase: 0 });

  const out = outWord(m);
  const flag = m.match(/\b(?:penalt(?:y|ies)|flag(?:s|ged)?)\b|\b(?:an?|another) (?:major|minor|gross(?: major)?)(?= (?:on|for) | *$)/);
  const did = whoGotShot(text);
  const trade = text.match(TRADE);
  const won = m.match(/\b(?:won|wins?|took|takes?|lost|loses?) (?:the|this|that) point\b/) ?? m.match(/(?<=\b(?:we|they) (?:(?:just|finally|actually|already|also|then) )?)(?:won|lost)(?= (?:it|that|this one|again|easy|easily|quick|quickly|fast|clean|big|with|by|because|cause|cuz|but|so|since|when|after|and) | in(?: \d| *$)| *$)/);
  // Asked, guessed, or about everyone else: nothing in it is sure.
  const all = doubtOfAll(m, raw);
  if (all && (out || flag || did || trade || won || facts.length || places.length)) return words(all, out ? 'Who is out?' : 'Who was it?');

  if (won) {
    const lead = leadOf(m, won.index!);
    const d = NO_POINT.test(short(m.slice(won.index! + won[0].length))) ? 'not' : doubtIn(lead, true);
    if (d === 'not' || d === 'might') return words(d, '');
    const subject = m.slice(0, won.index).match(/(?:\b(we|they)|(&+)) +(?:(?:just|finally|actually|already|also|then|did|do) )?$/);
    const t = subject?.[2] && teamSaid(text.slice(subject.index, won.index), ctx.teamNames);
    const k = subject?.[1] === 'we' ? ctx.us : subject?.[1] === 'they' ? ctx.us && otherTeam(ctx.us) : t || undefined;
    if (!k) return done('Which team won?');
    cmds.push({ kind: 'won', team: /^(?:won|win|took|take)/.test(won[0]) ? k : otherTeam(k) });
    return done();
  }

  if (unsure.length) return done(`“${unsure[0]}” fits more than one player`);
  if (trade) {
    const [a, b, more] = [...new Set(found.map((f) => f.p))];
    const d = doubtIn(leadOf(m, trade.index!).replace(/\b(?:won|lost|wins|loses|gets) (?=(?:the|a) $)/, ''), true);
    if (d === 'not' || d === 'might') return words(d, '');
    if (d === 'who' || !a || !b || more || a.team === b.team) return done('Who traded? Say it like “Moran trades with Holland”');
    plain(d);
    cmds.push({ kind: 'out', who: a }, { kind: 'out', who: b });
    return done();
  }
  const victim = did && found.find((f) => f.at === did.to);
  if (did && victim) {
    const lead = leadOf(m, did.from);
    const d = STILL_IN.test(short(m.slice(did.to))) ? 'not' : doubtIn(lead, true);
    if (d === 'not' || d === 'might') return words(d, '');
    const others = [...new Set(found.map((f) => f.p))].filter((p) => p !== victim.p);
    const by = others.length === 1 && found.some((f) => f.p === others[0] && f.at < did.from) ? others[0] : undefined;
    if (others.length && !by) return done('Who is out? Say it like “Moran out, shot by Holland”');
    // Heard without its "by", "Moran clipped Holland" is the other way round.
    if (did.unsure && by) maybe = `unless ${by.name} is the one who’s out`;
    else if (victim.bare) maybe = numberSaid(victim.p);
    // "Jaxon kills Moran", with no Jaxon here: Moran is still out.
    else if (d !== 'who' && lead.trim().split(' ').length > 2) plain(d);
    cmds.push({ kind: 'out', who: victim.p, by });
    return done();
  }
  const byIdx = text.search(/\b(shot by|by|from)\b/);
  const whos = [...new Set(found.filter((f) => byIdx < 0 || f.at < byIdx).map((f) => f.p))];
  if (whos.length > 1) return done('Two players in one call: split it with a period');
  const whoF = whos[0];
  const whoAt = found.find((f) => f.p === whoF);
  const byF = byIdx >= 0 ? found.find((f) => f.at > byIdx) : undefined;
  const by = byF?.p;
  /** Who it's about: the one named, or the picked player when nothing says it's someone else. */
  const about = (after: string) => whoF ?? (aboutThem(after) ? ctx.who : undefined);
  if (whoAt?.bare) maybe = numberSaid(whoF);
  /** The first reason something in it isn't sure, for when nothing else in it is. */
  let doubt: Doubt | undefined;

  // Things worth counting go in with whatever else the call says about that player.
  for (const f of facts) {
    const d = doubtIn(leadOf(signsOf(f.before, ctx), f.before.length), !!whoF);
    const who = about('');
    if (!plain(d)) doubt ??= d;
    else if (!who) doubt ??= 'who';
    else {
      // Did he shoot, or get shot?
      if (/\bshot (?:over|off) the top\b/.test(said.toLowerCase())) maybe = `unless ${who.name} is the one who got shot`;
      cmds.push({ kind: 'fact', who, fact: f.fact });
    }
  }
  if (facts.length && !cmds.some((c) => c.kind === 'fact') && !out && !places.length) return words(doubt!, 'Who was it?');

  if (/\bshot by\b/.test(text) && !whoF && by && !/\b(out|hit|eliminated)\b/.test(text)) {
    // "Jaxon got shot by Holland", with no Jaxon here: someone was named, so it isn't about the out before it.
    if (text.slice(0, text.search(/\bshot by\b/)).replace(SHOT_LEAD, '').trim()) return done('Who is out?');
    if (byF!.bare) maybe = numberSaid(by);
    cmds.push({ kind: 'shotBy', by });
    return done();
  }
  // "Moran is still in", and not "still in snake 1".
  const stillIn = m.match(/\b(?:still (?:in|up|playing)|back in|still alive|(?<=@ (?:(?:is|was|stays?|stayed|actually) )*)alive(?! (?:in|at|on|behind|inside) #))(?= +[^#\s]| *$)/);
  const lead = leadOf(m, out ? out.at : (stillIn?.index ?? 0));
  const after = short(m.slice(out ? out.end : m.length));
  // "Holland to snake 1, still alive" is a run.
  if ((out && NOT_IT.test(lead)) || (!out && stillIn && !places.some((x) => x.at < stillIn.index!))) {
    const d = doubtIn(lead.replace(NOT_IT, ' '), !!whoF);
    const who = about('');
    if (plain(d) && who) {
      cmds.push({ kind: 'notOut', who });
      return done();
    }
    doubt ??= 'not';
  } else if (out) {
    // A bunker on its own before it isn't where he was: "snake 1 is out".
    const d = STILL_IN.test(after) ? 'not' : doubtIn(lead, !!whoF) ?? (!whoF && / # (?:(?:is|was|got|gets) )?$/.test(lead) && !/ (?:in|at|on|to|into|behind|inside|from) # (?:(?:is|was|got|gets) )?$/.test(lead) ? 'who' : undefined);
    if (d === 'not' || d === 'might') doubt ??= d;
    else {
      // "Moran out", "Moran got shot": the name comes first. "...shot Woodward" could mean Woodward did the shooting.
      if (whoF && out.at < whoAt!.at) return done(`Who is out? Say it like “${whoF.name} out”`);
      const who = d === 'who' ? undefined : about(after);
      if (!who) return done('Who is out?');
      if (out.ask) maybe ??= out.ask;
      plain(d);
      // Sure who is out, but not who shot them: the out stands without a shooter.
      if (by && !nearly.some((n) => n.p === who) && (byF!.bare || nearly.some((n) => n.p === by))) {
        near = undefined;
        cmds.push({ kind: 'out', who });
      } else cmds.push({ kind: 'out', who, by });
      return done();
    }
  }
  if (flag) {
    const at = flag.index!;
    const before = leadOf(m, at).replace(/\b(?:major|minor|gross) /g, '').replace(/\b(?:they |we )?(?:called|call|threw|throws|gave|gives?|put|puts) (?=(?:an?|the|another|\w+) $|$)/, '');
    const between = whoF && at < whoAt!.at ? short(m.slice(at + flag[0].length, whoAt!.at + 1)) : ' ';
    const no = /\b(?:no|not|didnt|did not|wasnt|never)(?: (?:get|got|a|an|the|any|called|given|for|major|minor))* $/;
    const d = WAVED_OFF.test(m) && !no.test(before) ? 'not' : doubtIn(before.replace(no, ' '), !!whoF) ?? doubtIn(between.replace(/\bthrown\b/, ' '), true);
    const who = d === 'who' ? undefined : about(short(m.slice(at + flag[0].length)));
    if (d === 'not' || d === 'might') return words(d, '');
    if (!who) return done('Who got the penalty?');
    plain(d);
    const level = /\bgross\b/.test(text) ? 'gross' : /\bmajor\b/.test(text) ? 'major' : undefined;
    cmds.push(no.test(before) ? { kind: 'noPenalty', who } : { kind: 'penalty', who, level });
    return done();
  }
  // Longest place name said wins ("snake 1" beats "snake"), in the player's own half or the middle, unless the call
  // says whose bunker it is ("their snake 1").
  const isSaid = (n: string) => text.includes(' ' + wordsToDigits(n) + ' ') || text.includes(' ' + n + ' ');
  const seen = places.map((p): Mention & { d?: Doubt | 'left' } => {
    const from = m.slice(0, p.at).search(/#*$/);
    return { ...p, d: doubtThere(leadOf(m, from), text.slice(from, p.at), short(m.slice(p.at + p.name.length)), !!whoF) };
  });
  // Not what they shot at or left, and "their" belongs to its own bunker only: "Dorito 2, shooting their snake 1".
  // "Snake 1, at the snake" is one bunker said twice.
  const went = seen
    .filter((p) => !p.d || typeof p.d === 'object')
    .filter((p, i, list) => !list.some((o, j) => j !== i && (o.name.startsWith(p.name + ' ') || (o.name === p.name && o.whose === p.whose && j < i))));
  if (went.length > 1) return done('Two bunkers in one call: split it with a period');
  if (seen.length && !went.length) {
    if (cmds.some((c) => c.kind === 'fact')) return done();
    const d = doubt ?? (['not', 'might', 'who'] as const).find((x) => seen.some((p) => p.d === x));
    return d ? words(d, `Who went to ${seen[0].name}?`) : done('Didn’t catch where they went');
  }
  // A player and one of those things, with no place: that's the whole call.
  if (cmds.some((c) => c.kind === 'fact') && !went.length) return done();
  const who = about('');
  const before = went.length ? ` ${went[0].name} ` : text;
  const whose = went[0]?.whose;
  if (went[0]) plain(went[0].d as undefined | { word: string });
  let half: TeamKey | undefined;
  let unclear = false;
  if (who && whose && whose !== 'own') {
    const w = whose;
    // From our side of the field, an opponent at "their snake 1" could mean theirs or ours: ask, never guess.
    const t = w === 'far' ? otherTeam(who.team) : w === 'our' ? ctx.us : w === 'their' ? (ctx.us && who.team !== ctx.us ? undefined : otherTeam(who.team)) : w;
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
  if (two && !longer && !place && !who) return done(`Who went to ${same[0].name}?`);
  if (two && !longer && !place) return done(`Which ${same[0].base}? ${sides(same[0].base!) ? `Say snake ${same[0].base} or Dorito ${same[0].base}` : same[0].side === 'mid' ? 'There are two on the 50' : 'There are two'}`);
  if (place) {
    if (!who) return done(`Who went to ${place.name}?`);
    // "A guy in the snake wedge watching Moran": the player comes before where they went.
    const placeAt = text.search(new RegExp(`\\b(?:${esc(place.name)}|${esc(wordsToDigits(place.name))})\\b`));
    if (whoF && placeAt >= 0 && whoAt!.at > placeAt) return done(`Who went to ${place.as ?? place.name}? Say it like “${whoF.name} to ${place.name}”`);
    if (unclear && place.side !== 'mid') return done(`Whose ${place.name}? Say the team’s name before it`);
    // "Snake tower" isn't the tower: a side that doesn't go with this bunker is asked about.
    if (new RegExp(`\\b(?:snake|dorito) ${esc(place.name)} `).test(text)) return done(`Which ${place.name}?`);
    if (two) maybe = `usually the ${place.as ?? place.name}, but could be the ${same.find((pl) => pl !== place)!.as}`;
    else if (whose === 'far' && place.side !== 'mid') maybe = 'the farther one';
    // "Holland went to snake 2, not snake 1".
    const fix = /\b(?:not|instead of) (?:to |in |at |into )?#/.test(short(m)) || /\b(actually|instead|correction|really)\b/.test(text);
    // The move first, so what they did there is saved there.
    const did = cmds.filter((c) => c.kind === 'fact');
    cmds.splice(cmds.length - did.length, did.length, { kind: 'move', who, to: place, shooting: /\b(shooting|firing|laning|lane|bcs|bcd|bc alpha|bc home)\b/.test(text), fix: fix || undefined, half: place.side === 'mid' ? undefined : half }, ...did);
    return done();
  }
  const which = longer ?? mine.filter((pl) => pl.base && isSaid(pl.base)).sort((a, b) => b.base!.length - a.base!.length)[0];
  if (which) return done(`Which ${which.base}? Say ${which.side === 'mid' && sides(which.base!) ? `snake ${which.base} or Dorito ${which.base}` : `${which.base} 1, 2…`}`);
  if (doubt) return words(doubt, 'Who is out?');
  if (found.length && !cmds.length) return done('Didn’t catch where or what');
  // Only a part of the point ("mid game") is fine alone; with other words it said something we didn't catch.
  const rest = text.replace(/\b(off|on|in|the|break ?out|break|horn|mid ?game|close ?out|end ?game|next|moment|beat|then|and|after|that)\b/g, '').trim();
  if (cmds.length && rest) return done('Didn’t catch a call');
  return cmds.length ? done() : done('Didn’t catch a call');
}

const PHASE_LEAD = /^(off the (br(?:eak|ake)|horn)|on the br(?:eak|ake)|br(?:eak|ake) ?out|mid ?game|close ?out|end ?game|then|and then|after that|(in |on )?(this point|point (number )?\w+))\b|^(actually|correction|wait|sorry|no|oh)\.?$/i;
/** Short add-ons that belong to the call before them. */
const TAIL = /^(shooting|firing|laning|(still )?alive|(on|off) the (break|horn)|in (the )?(breakout|mid ?game|close ?out)|at the \w+( \w+)?|(shooting |all )?soup|(and )?(called |is |he is |hes |shes )?clean|still in|(shooting )?over the top|popping the top|(not|instead of) (the )?[\w ]{1,24})\.?$/i;
/** Said after a call, these make it a guess. */
const GUESS_TAIL = /^(?:(?:and|but) )?(?:i(?:['’]?m)? (?:not sure|think(?: so)?|guess(?: so)?|believe(?: so)?|don['’]?t know)|maybe|probably|possibly|perhaps|not sure|unsure|i['’]?m not (?:sure|certain)|could be|might be|who knows|why|or something|hopefully|hard to (?:say|tell)|(?:(?:in|on|for) )?(?:the )?(?:next|last) (?:point|game|match|time)|right\?|yeah\?|huh\?)\W*$/i;
/** Said about the call before it, naming no one: "he was not out", "it bounced", "they waved it off", "ref says he's good". */
const DENIAL = new RegExp(
  String.raw`^(?:(?:and|but|so|well|oh) )*(?:(?:he|she|it|they|that|there|paint|the ball|(?:the )?(?:ref(?:eree)?s?|flag|penalty|call))(?:['’]?(?:s|re))? )?(?:(?:is|was|are|were|did|does|has|had|got|gets) )?(?:${[
    String.raw`not\b|never\b|(?:is|was|did|does|has|are|were)n['’]?t\b|still (?:in|alive|up|playing)\b|bounced\b|(?:kept|keeps) (?:on )?playing\b`,
    String.raw`wav(?:es?|ed)\b|(?:took|call(?:s|ed)?) (?:it|that|the (?:flag|penalty|point)) (?:back|off)\b|picked (?:it|the flag) up\b|picked up(?: the (?:flag|penalty))?(?=\W*$)|dropped (?:it|the (?:flag|penalty))\b|chang(?:es?|ed) (?:their|his|her) minds?\b|overturned\b|(?:is |['’]?s )?no (?:flag|penalty|call)(?=\W*$)`,
    String.raw`(?:(?:puts?|lets?|sends?|sent) (?:him|her|them) )?back in(?=\W*$|\s*[,.!?;]| the (?:game|point)\b)|(?:brought|put|let|called|sent) (?:him|her|them) back\b`,
    String.raw`(?:stops?|stopped|turned (?:back|around)|(?:pushed|sent) back|(?:goes|went|comes|came|runs|ran|falls|fell|turns) (?:right |straight )?back|cut off|shut down)(?=\W*$)|(?:an? )?re-?play\w*\b`,
    String.raw`(?:(?:says?|said|call(?:s|ed)?|ruled) (?:(?:him|her|them|it|that) )?(?:(?:he|she|they|it|that)(?:['’]?(?:s|re)| is| was| were)? )?)?(?:(?:still|actually|all) )?(?:good|clean|fine|ok(?:ay)?|alive|in|no)(?=\W*$)`,
  ].join('|')})`,
  'i',
);
/** The whole sentence is an "if", or about another point: nothing in it happened now. */
const ELSEWHERE = /^\W*(?:(?:and|so|but|ok|okay|well|then|on|in|for|the|like)\b\W*)*(?:if|unless|whenever|(?:next|last|previous) (?:point|game|match|time)|(?:every|each) (?:time|point|game))\b/i;

/**
 * Splits what was heard into calls, at each sentence end, comma, "and", or "then" ("Holland to the snake and Howe
 * took the Dorito"). A lead-in like "mid game," joins the call after it, and a short tail like ", shooting" joins
 * the call before it. Any other piece that names no player is its own line, so it can't change someone else's call.
 */
export function splitCalls(text: string, ctx: Ctx): string[] {
  const cover = coverOwn(ctx);
  return cover ? splitText(cover.hide(text), cover.ctx).map(cover.show) : splitText(text, ctx);
}

function splitText(text: string, ctx: Ctx): string[] {
  const names = (t: string) => findPlayers(plainText(t, ctx), ctx.players, ctx.teamNames, placeWords(ctx));
  const nearly = (t: string) => nearNames(plainText(t, ctx), ctx.players, [], notNames(ctx)).length > 0;
  const hasName = (t: string) => nearly(t) || names(t).found.length > 0 || names(t).unsure.length > 0;
  const standsAlone = (t: string) => hasName(t) || /^(we|they)\b|\b(we|they)\b.*\b(won|lost|win|lose|took|take)\b|\b(won|lost) the point\b|\bnext (moment|beat)\b|\bundo\b/i.test(t);
  // "Ben Challenger, the snake one": a bare name, then what they did.
  const onlyName = (t: string) => {
    let w = plainText(t, ctx);
    for (const p of ctx.players) for (const part of [allSaid(p.name), ...said(p.name).split(/\s+/)]) if (part) w = w.split(' ' + part + ' ').join(' ');
    return !w.replace(/\b(number|#|\d{1,3}|from|on|the|blue|orange)\b/g, '').trim();
  };
  const hasAction = (t: string) => {
    const w = plainText(t, ctx);
    return OUT_WORDS.test(w) || /\b(penalty|flag)\b/.test(w) || ctx.places.some((pl) => w.includes(' ' + pl.name + ' '));
  };
  const onlyCue = (t: string) => !t.replace(CUE_FIRST, '').trim();
  const afterName = (t: string, p: VoicePlayer) => {
    const f = names(t).found.find((x) => x.p === p)!;
    return plainText(t, ctx).slice(f.at + f.len).trim();
  };
  /**
   * "No wait", "he was not out", and "I think" go on the line of the call they're about: the one right before (an out,
   * not its "shot by"), or an earlier one about the player it names, or the flag. When what comes next names a player,
   * it's a call of its own.
   */
  const joinBack = (lines: string[]): string[] => {
    // Nobody picked: "Out. No wait, he's still in." still goes together.
    const read = (t: string) => parseCall(t, { ...ctx, who: ctx.who ?? ctx.players[0] });
    const kind = (t: string) => kindOf(read(t));
    const who = (t: string) => names(t).found.find((f) => !f.bare)?.p;
    const joined: string[] = [];
    /** The last call of this kind, about this player. */
    const last = (k: VoiceCommand['kind'] | undefined, p?: VoicePlayer) => joined.map((t) => kind(t) === k && (!p || who(t) === p)).lastIndexOf(true);
    for (const line of lines) {
      const denies = !hasName(line) && DENIAL.test(line);
      let i = joined.length - 1;
      // "Holland got hit. The ref checked him. He's good."
      while (i > 0 && (kind(joined[i]) === 'shotBy' || (denies && (kind(joined[i]) ?? 'fact') === 'fact' && !hasName(joined[i]) && !hasAction(joined[i])))) i--;
      const glue = (t: string, at = i) => (joined[at] += (/[.!?;…]$/.test(joined[at]) ? ' ' : ', ') + t);
      const cue = line.match(CUE_FIRST)?.[0];
      const next = cue === undefined ? line : line.slice(cue.length);
      const was = i >= 0 ? kind(joined[i]) : undefined;
      const p = who(next);
      if (was && was !== 'shotBy' && !pointSaid(next)) {
        if (cue !== undefined && next && standsAlone(next) && !/^(?:we|they) did(?:n['’]?t)?\W*$/i.test(next)) {
          const k = kind(next);
          // "Holland out. Howe to snake 1. No, Holland's still in": it's Holland's that is taken back.
          const same = p && k !== was ? last(k === 'notOut' ? 'out' : k === 'noPenalty' ? 'penalty' : k, p) : -1;
          if (TAKES_BACK.test(cue) || !k || k === was) {
            glue(cue.replace(/[\s,]+$/, ''), same < 0 ? i : same);
            joined.push(next);
            continue;
          }
        } else if (cue !== undefined || denies || GUESS_TAIL.test(line)) {
          // "The flag got picked up" is about a penalty, or nothing here.
          const at = cue === undefined && /\bflag|\bpenalty/i.test(line) ? last('penalty') : i;
          if (at >= 0) {
            glue(line, at);
            continue;
          }
        } else if (p && !kind(line) && !hasAction(line)) {
          // "Holland didn't make it", or "not Holland".
          const at = DENIAL.test(afterName(line, p)) ? last('move', p) : notHim(line, ctx) ? joined.map((t) => !!kind(t) && who(t) === p).lastIndexOf(true) : -1;
          if (at >= 0) {
            glue(line, at);
            continue;
          }
        }
      }
      joined.push(line);
    }
    return joined;
  };
  const out: string[] = [];
  // "Point 1. Seattle lost the point.": a lead-in said as its own sentence carries into the next one.
  let carry = '';
  // The phone often hears a pause as a comma: "shot by, Holland" is one call.
  // "Moran and Holland trade" is one call too, and "Holland out sorry Howe out" is two.
  const heard = text
    .replace(/\b(shot by), /gi, '$1 ')
    .replace(/ and (?=[\w’'-]+(?: [\w’'-]+)? trad(?:e|ed|es)\b)/gi, ' & ')
    // "No Holland is still in", without its comma. "No Holland in the snake" is something else.
    .replace(NO_NAME, (all, no: string, name: string) => (names(name).found.some((f) => !f.bare) ? `${no}, ${all.slice(no.length + 1)}` : all))
    .replace(new RegExp(String.raw`(?<=[^\s,.!?;]) (${CUE})`, 'gi'), (all, cue: string) => (/^(?:actually|wait|hold|hang)/i.test(cue) && !TAKES_BACK.test(cue) ? all : `, ${cue.replace(/[\s,]+$/, '')}${/[.!?;]\s*$/.test(cue) ? ' ' : ', '}`));
  for (const sentence of heard.split(/(?<=[.!?;…])\s+|\n+/)) {
    if (ELSEWHERE.test(sentence)) {
      out.push((carry ? carry + ', ' : '') + sentence);
      carry = '';
      continue;
    }
    const pieces = sentence
      .split(/\s*,\s*|\s+(?:and then|and|then)\s+/i)
      .map((x) => x.trim())
      .filter(Boolean);
    const calls: string[] = [];
    let lead = carry;
    carry = '';
    // "Point 3, Holland out, Howe to snake 1": both are about point 3.
    let at = '';
    for (const piece of pieces) {
      const add = (t: string) => {
        const line = (lead ? lead + ', ' : '') + t;
        lead = '';
        if (pointSaid(line)) at = `Point ${pointSaid(line)}, `;
        calls.push(pointSaid(line) ? line : at + line);
      };
      if (onlyCue(piece) && !/^\W*undo\b/i.test(piece)) lead = (lead ? lead + ', ' : '') + piece;
      else if (standsAlone(piece)) add(piece);
      else if (PHASE_LEAD.test(piece) && !OUT_WORDS.test(piece)) lead = (lead ? lead + ', ' : '') + piece;
      else if (calls.length && !lead && (TAIL.test(piece) || GUESS_TAIL.test(piece) || (THEN_OUT.test(piece) && takeFacts(plainText(calls[calls.length - 1], ctx)).facts.some((f) => f.fact === 'ref')) || (hasAction(piece) && onlyName(calls[calls.length - 1])))) calls[calls.length - 1] += ', ' + piece;
      // Anything else that names no one is its own line (plain text to fix), never glued onto someone's call.
      else add(piece);
    }
    if (lead) {
      if (calls.length && !onlyCue(lead)) calls[calls.length - 1] += ', ' + lead;
      else carry = lead.replace(/[.!?;]+$/, '');
    }
    out.push(...calls);
  }
  if (carry) out.push(carry);
  return joinBack(out.map((c) => c.replace(/^[,\s]+|[,\s]+$/g, '')).filter(Boolean)).flatMap((c) => {
    // Sure who is out, but not who shot them: two lines, so the out stays on and only the shooter is a suggestion.
    const m = c.match(/^(.*\b(?:out|hit|eliminated|elimd|elimmed|dead|gone|shot|tagged|bounced|clipped|killed|bunkered)) by (.+)$/i);
    if (!m || pointSaid(c) || takenBack(c, ctx) || !names(m[1]).found.length) return [c];
    const by = parseCall(`shot by ${m[2]}`, ctx);
    return by.near || (by.maybe && by.cmds.length) ? [m[1], `shot by ${m[2]}`] : [c];
  });
}

/** The lines of one talk, in the order said. Once one is about someone else, the ones after it aren't the picked player's. */
export function parseLines(lines: string[], ctx: Ctx): Call[] {
  let who = ctx.who;
  return lines.map((l) => {
    const c = parseVoice(l, { ...ctx, who });
    if (c.other) who = undefined;
    return c;
  });
}

/** Every call in what was heard, in the order said (a phase word applies to the calls after it). */
export function callsFrom(text: string, ctx: Ctx): Call[] {
  return parseLines(splitCalls(text, ctx), ctx);
}

/** Words for the model's hint: names that may be said on this field. */
export function hintWords(ctx: Ctx): string[] {
  const places = [...new Set(ctx.places.filter((p) => !p.as || p.own).map((p) => p.base ?? p.name))].map((n) => n.replace(/\b\w/g, (c) => c.toUpperCase()));
  return [...ctx.players.map((p) => p.name), ...places, ctx.teamNames.A, ctx.teamNames.B, 'out', 'shot by', 'penalty', 'mid game', 'close out'];
}
