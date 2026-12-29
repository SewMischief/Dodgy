// Voice calls: words heard by the phone's own offline model (src/track/listen) matched against a small vocabulary:
// player names and numbers, bunker and zone names, and a few action words. It never guesses: a call that names no
// one, or a name that fits two players, stays plain text for the person to fix.

import type { Fact, Phase, TeamKey } from './types';
import { nearNames } from './voiceNames.ts';
import { NOT_SURE, plainOuts, takeFacts, THEN_OUT, TRADE, whoGotShot } from './voiceWords.ts';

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
  | { kind: 'penalty'; who: VoicePlayer }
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

/** A name the way a call has it: "D'Acquisto" is "dacquisto". */
const said = (name: string) => name.toLowerCase().replace(/[’']/g, '');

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
    if (cands.length === 1) found.push({ p: cands[0], at: m.index ?? 0 });
    else if (cands.length > 1) unsure.push(m[2]);
  }
  const taken = new Set(found.map((f) => f.p));
  // Full names first, then single first or last names that fit exactly one player.
  for (const p of players) {
    const full = said(p.name).trim();
    const i = full ? text.search(new RegExp(`\\b${esc(full)}\\b`)) : -1;
    if (i >= 0 && !taken.has(p)) found.push({ p, at: i }), taken.add(p);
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

/** Bunkers a call names, in the order said, each with whose it is when the words right before it say so. */
interface Mention {
  at: number;
  name: string;
  whose?: 'own' | 'our' | 'their' | 'far' | TeamKey;
  /** "from Dorito 2 to ...": where they left. */
  from: boolean;
}

/** "their snake 1", "our Dorito 2", "Collision's Dorito 3". No `whose` means the player's own half. */
function mentions(text: string, ctx: Ctx): Mention[] {
  const names = [...new Set(ctx.places.flatMap((p) => [p.name, wordsToDigits(p.name), p.base ?? p.name]))].sort((a, b) => b.length - a.length).map(esc);
  if (!names.length) return [];
  const teamWords = (k: TeamKey) => {
    const full = ctx.teamNames[k].toLowerCase().replace(/[’']/g, '');
    const others = ctx.teamNames[other(k)].toLowerCase().split(/\s+/);
    return [full, ...full.split(/\s+/).filter((w) => w.length >= 5 && !others.includes(w)), k === 'A' ? 'blue' : 'orange'].map(esc).join('|');
  };
  const says: Array<[NonNullable<Mention['whose']>, RegExp]> = [
    ['own', /\b(?:(?:our|their|his|her|its|my) own|his|her|own) $/],
    // "to there snake 1" is "their", misheard.
    ['their', /\b(?:theirs?|(?:to|into|at) (?:there|theyre)|(?:other|opposing) (?:teams?|sides?)|opponents?|enemys?) $/],
    ['far', /\b(?:other|far|farther|further) $/],
    ['our', /\b(?:our|my) $/],
    // "Collision's Dorito 3", or "to the Collision Dorito 3". Not "12 from Seattle, snake 1": that's who, not where.
    ...(['A', 'B'] as const).map((k): [TeamKey, RegExp] => [k, new RegExp(`\\b(?:(?:${teamWords(k)})s|(?:to|into|in|at|on) (?:the )?(?:${teamWords(k)})) $`)]),
  ];
  return [...text.matchAll(new RegExp(`\\b(?:${names.join('|')})\\b`, 'g'))].map((m) => {
    const lead = text.slice(0, m.index);
    const hit = says.find(([, re]) => re.test(lead));
    return { at: m.index, name: m[0], whose: hit?.[0], from: /\bfrom (?:the )?$/.test(hit ? lead.replace(hit[1], '') : lead) };
  });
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

/** What comes after these is what they shot or looked at, not where they went. */
const AT_WORDS = /\b(?:shoot(?:s|ing)?|fir(?:es|ing)|lan(?:e|es|ing)|aim(?:s|ing)|fac(?:es|ing)|look(?:s|ing)|watch(?:es|ing)|cover(?:s|ing)|pin(?:s|ning)|across from)\b/;

/** All that can come before a bare "shot by Holland" that adds to the out before it. */
const SHOT_LEAD = /\b(?:and|then|and then|so|he|she|they|it|that|was|were|is|got|gets|actually|great|nice|good|off the (?:break|horn)|on the break|break ?out|mid ?game|close ?out|end ?game)\b/g;

const OUT_WORDS = /\b(out|hit|eliminated|elimd|elimmed|dead|gone|shot|tagged|bounced|clipped|killed)\b/;

export function parseVoice(raw: string, ctx: Ctx): Call {
  const cover = coverOwn(ctx);
  if (!cover) return parseCall(raw, ctx);
  const c = parseCall(cover.hide(raw), cover.ctx);
  return {
    ...c,
    said: raw.trim(),
    why: c.why && cover.show(c.why),
    cmds: c.cmds.map((m) => (m.kind === 'move' ? { ...m, to: cover.real.get(m.to) ?? m.to } : m)),
  };
}

function parseCall(raw: string, ctx: Ctx): Call {
  const said = raw.trim();
  let text = ' ' + wordsToDigits(noMarks(raw.replace(/,\s*out\b/gi, ', called out').replace(/[.,!?;:]/g, ' '), ctx.players)).replace(/\s+/g, ' ').trim() + ' ';
  // "Point 3, ..." names the point; its number is never a player's.
  const pm = text.match(/\b(?:in |on )?point (?:number )?(\d{1,2})\b/);
  const point = pm ? Number(pm[1]) : undefined;
  if (pm) text = text.replace(pm[0], ' ').replace(/ +/g, ' ');
  text = plainOuts(text.replace(/\b(snake|dorito) side (?=\w)/g, '$1 ')); // "the snake side brick"
  const { facts, rest: plain } = takeFacts(text);
  text = plain;
  const cmds: VoiceCommand[] = [];
  let named = false;
  let near: string[] | undefined;
  let maybe: string | undefined;
  const done = (why?: string): Call => (why ? { said, cmds: [], why, point, named } : { said, cmds, point, named, near, maybe });
  if (/\b(undo|scratch that)\b/.test(text)) return { said, cmds: [{ kind: 'undo' }], point };
  if (/\bnext (beat|moment)\b/.test(text)) cmds.push({ kind: 'nextBeat' });
  // "Breaks out to the snake" and "a ball out of his gun" aren't outs.
  const noPhaseWords = text.replace(/\b(?:break(?:s|ing)?|broke) ?out|close ?out|\b(?:ball|balls|paint|something) out of\b/g, '');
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
  const NEG = /\b(wasnt|was not|werent|isnt|never|didnt|did not|no|not)\b/;
  if (TRADE.test(text)) {
    if (NEG.test(text) || NOT_SURE.test(text)) return done('Didn’t catch a call');
    const [a, b, more] = [...new Set(found.map((f) => f.p))];
    if (!a || !b || more || a.team === b.team) return done('Who traded? Say it like “Moran trades with Holland”');
    cmds.push({ kind: 'out', who: a }, { kind: 'out', who: b });
    return done();
  }
  const did = whoGotShot(text);
  const victim = did && found.find((f) => f.at === did.to)?.p;
  if (did && victim && NOT_SURE.test(text)) return done('Didn’t catch a call');
  if (did && victim && !NEG.test(text)) {
    const others = [...new Set(found.map((f) => f.p))].filter((p) => p !== victim);
    const by = others.length === 1 && found.some((f) => f.p === others[0] && f.at < did.from) ? others[0] : undefined;
    if (others.length && !by) return done('Who is out? Say it like “Moran out, shot by Holland”');
    // Heard without its "by", "Moran clipped Holland" is the other way round.
    if (did.unsure && by) maybe = `unless ${by.name} is the one who’s out`;
    cmds.push({ kind: 'out', who: victim, by });
    return done();
  }
  const byIdx = text.search(/\b(shot by|by|from)\b/);
  const whos = [...new Set(found.filter((f) => byIdx < 0 || f.at < byIdx).map((f) => f.p))];
  if (whos.length > 1) return done('Two players in one call: split it with a period');
  const whoF = whos[0];
  const by = byIdx >= 0 ? found.find((f) => f.at > byIdx)?.p : undefined;
  const who = whoF ?? ctx.who;

  // Corrections: "Moran wasnt out", "Moran was still alive", "no penalty on 7".
  // Things worth counting go in with whatever else the call says about that player.
  if (facts.length) {
    if (!who) return done('Who was it?');
    // Did he shoot, or get shot?
    if (/\bshot (?:over|off) the top\b/.test(said.toLowerCase())) maybe = `unless ${who.name} is the one who got shot`;
    // "Moran wasn't shooting soup".
    if (NEG.test(text) && !/\bnot out\b/.test(text)) return done('Didn’t catch a call');
    cmds.push(...facts.map((fact) => ({ kind: 'fact' as const, who, fact })));
  }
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
    if (NOT_SURE.test(text)) return done('Didn’t catch a call');
    // "Moran out", "Moran got shot": the name comes first. "...shot Woodward" could mean Woodward did the shooting.
    const outAt = noPhaseWords.search(OUT_WORDS);
    if (whoF && outAt < (found.find((f) => f.p === whoF)?.at ?? 0)) return done(`Who is out? Say it like “${whoF.name} out”`);
    if (/\bshot by\b/.test(text) && !whoF && by && !/\b(out|hit|eliminated)\b/.test(text)) {
      // "Jaxon got shot by Holland", with no Jaxon here: someone was named, so it isn't about the out before it.
      if (text.slice(0, text.search(/\bshot by\b/)).replace(SHOT_LEAD, '').trim()) return done('Who is out?');
      cmds.push({ kind: 'shotBy', by });
      return done();
    }
    if (!who) return done('Who is out?');
    // Sure who is out, but not who shot them: the out stands without a shooter.
    const unsureBy = nearly.find((n) => n.p === by);
    if (unsureBy && !nearly.some((n) => n.p === who)) {
      near = undefined;
      cmds.push({ kind: 'out', who });
    } else cmds.push({ kind: 'out', who, by });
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
  let before = notAt >= 0 ? text.slice(0, notAt) + ' ' : text;
  let whose: Mention['whose'];
  // "At the snake, snake 1" is one bunker said twice.
  const all = mentions(before, ctx).filter((m, i, list) => !list.some((o, j) => j !== i && (o.name.startsWith(m.name + ' ') || (o.name === m.name && o.whose === m.whose && j < i))));
  const cut = before.search(AT_WORDS);
  const went = all.filter((m) => !m.from && (cut < 0 || m.at < cut));
  // "Jackson left from Dorito 1" isn't where they went, but "shooting from Dorito 1" is where they are.
  if (went.length || all.length > 1 || all.some((m) => m.whose || (m.from && cut < 0))) {
    // Not what they shot at, and "their" belongs to its own bunker only: "Dorito 2, shooting their snake 1".
    if (went.length > 1) return done('Two bunkers in one call: split it with a period');
    if (!went.length) return done('Didn’t catch where they went');
    before = ` ${went[0].name} `;
    whose = went[0].whose;
  }
  let half: TeamKey | undefined;
  let unclear = false;
  if (who && whose && whose !== 'own') {
    const w = whose;
    // From our side of the field, an opponent at "their snake 1" could mean theirs or ours: ask, never guess.
    const t = w === 'far' ? other(who.team) : w === 'our' ? ctx.us : w === 'their' ? (ctx.us && who.team !== ctx.us ? undefined : other(who.team)) : w;
    if (!t || !who.side) unclear = true;
    else if (t !== who.team) half = t;
  }
  const side = half ? (who?.side === 'left' ? 'right' : 'left') : who?.side;
  // A player and one of those things, with no place: that's the whole call.
  if (facts.length && !all.length) return done();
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
    if (whoF && placeAt >= 0 && (found.find((f) => f.p === whoF)?.at ?? 0) > placeAt) return done(`Who went to ${place.as ?? place.name}? Say it like “${whoF.name} to ${place.name}”`);
    if (unclear && place.side !== 'mid') return done(`Whose ${place.name}? Say the team’s name before it`);
    // "Snake tower" isn't the tower: a side that doesn't go with this bunker is asked about.
    if (new RegExp(`\\b(?:snake|dorito) ${esc(place.name)} `).test(text)) return done(`Which ${place.name}?`);
    if (two) maybe = `usually the ${place.as ?? place.name}, but could be the ${same.find((pl) => pl !== place)!.as}`;
    else if (whose === 'far' && place.side !== 'mid') maybe = 'the farther one';
    const fix = notAt >= 0 || /\b(actually|instead|correction|really)\b/.test(text);
    // The move first, so what they did there is saved there.
    const did = cmds.filter((c) => c.kind === 'fact');
    cmds.splice(cmds.length - did.length, did.length, { kind: 'move', who, to: place, shooting: /\b(shooting|firing|laning|lane|bcs|bcd|bc alpha|bc home)\b/.test(text), fix: fix || undefined, half: place.side === 'mid' ? undefined : half }, ...did);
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
const TAIL = /^(shooting|firing|laning|(still )?alive|(on|off) the (break|horn)|in (the )?(breakout|mid ?game|close ?out)|at the \w+( \w+)?|(shooting |all )?soup|(and )?(called |is |he is |hes |shes )?clean|still in|(shooting )?over the top|popping the top|(not|instead of) (the )?[\w ]{1,24})\.?$/i;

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
  const names = (t: string) => findPlayers(' ' + wordsToDigits(noMarks(t.replace(/[.,!?;:]/g, ' '), ctx.players)) + ' ', ctx.players, ctx.teamNames, placeWords(ctx));
  const nearly = (t: string) => nearNames(' ' + wordsToDigits(noMarks(t.replace(/[.,!?;:]/g, ' '), ctx.players)).trim() + ' ', ctx.players, [], notNames(ctx)).length > 0;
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
  // "Moran and Holland trade" is one call too.
  for (const sentence of text.replace(/\b(shot by), /gi, '$1 ').replace(/ and (?=[\w’'-]+(?: [\w’'-]+)? trad(?:e|ed|es)\b)/gi, ' & ').split(/(?<=[.!?;])\s+|\n+/)) {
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
      else if (calls.length && (TAIL.test(piece) || (THEN_OUT.test(piece) && takeFacts(' ' + wordsToDigits(calls[calls.length - 1].replace(/[.,!?;:’']/g, ' ')) + ' ').facts.includes('ref')) || (hasAction(piece) && onlyName(calls[calls.length - 1])))) calls[calls.length - 1] += ', ' + piece;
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
  return out.map((c) => c.replace(/^[,\s]+|[,\s]+$/g, '')).filter(Boolean).flatMap((c) => {
    // Sure who is out, but not who shot them: two lines, so the out stays on and only the shooter is a suggestion.
    const m = c.match(/^(.*\b(?:out|hit|eliminated|elimd|elimmed|dead|gone|shot|tagged|bounced|clipped|killed|bunkered)) by (.+)$/i);
    if (!m || /\bpoint (number )?\w+/i.test(c) || !parseVoice(`shot by ${m[2]}`, ctx).near || !names(m[1]).found.length) return [c];
    return [m[1], `shot by ${m[2]}`];
  });
}

/** Every call in what was heard, in the order said (a phase word applies to the calls after it). */
export function callsFrom(text: string, ctx: Ctx): Call[] {
  return splitCalls(text, ctx).map((c) => parseVoice(c, ctx));
}

/** Words for the model's hint: names that may be said on this field. */
export function hintWords(ctx: Ctx): string[] {
  const places = [...new Set(ctx.places.filter((p) => !p.as || p.own).map((p) => p.base ?? p.name))].map((n) => n.replace(/\b\w/g, (c) => c.toUpperCase()));
  return [...ctx.players.map((p) => p.name), ...places, ctx.teamNames.A, ctx.teamNames.B, 'out', 'shot by', 'penalty', 'mid game', 'close out'];
}
