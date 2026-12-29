// Names the phone nearly heard ("Takaguchi" for Sakaguchi). Only the word where a name belongs is looked at (before
// "out" or "to", after "shot by" or "penalty on"), only against the players on the field, and only when one player is
// clearly closest. It's a suggestion: the check sheet shows what was heard and leaves it off until it's ticked.
import type { VoicePlayer } from './voice';

const VOWELS = 'aeiou';
/** Letters that sound close, so a mix-up between them counts half. */
const CLOSE = ['td', 'pb', 'kg', 'fv', 'sS', 'mn'];

/** A name roughly as it sounds: "Leaval" and "Leival" come out the same. */
export function soundKey(word: string): string {
  return word
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/ph/g, 'f')
    .replace(/ch/g, 'C')
    .replace(/sh/g, 'S')
    .replace(/c|q/g, 'k')
    .replace(/z/g, 's')
    .replace(/ee|ea|ei|ie|ey|(?!^)y/g, 'i')
    .replace(/(.)\1+/g, '$1')
    .replace(/(.{3,}[^aeiou])e$/, '$1');
}

function swap(a: string, b: string): number {
  if (a === b) return 0;
  if (VOWELS.includes(a) && VOWELS.includes(b)) return 0.5;
  return CLOSE.some((c) => c.includes(a) && c.includes(b)) ? 0.5 : 1;
}

/** How different two names sound: 0 = the same, 1 = nothing in common. */
export function soundGap(a: string, b: string): number {
  const x = soundKey(a);
  const y = soundKey(b);
  let row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + swap(x[i - 1], y[j - 1])));
    row = next;
  }
  return row[y.length] / Math.max(x.length, y.length, 1);
}

const MAX_GAP = 0.3;
/** Short names sound like too many other words, so they need to be closer. */
const MAX_GAP_SHORT = 0.2;
/** The next player must be at least this much further off, or it could be either. */
const CLEAR_BY = 0.12;

/** Words that are never a misheard name. */
const PLAIN = new Set(
  'a an the i we you he she it they them their there his her our who someone somebody nobody everyone everybody player players guy guys kid team ref both all two one and then that this but so now not no never was is got gets just still almost also only point game snake dorito left right back front'.split(' '),
);

const LEAD = String.raw`(?:(?:off|on|in|the|break ?out|break|horn|mid ?game|close ?out|end ?game|and|then|after that|next moment|next beat) )*`;
const NAME = String.raw`((?:[^\s\d]+ ){1,3}?)`;
const SLOTS = [
  new RegExp(String.raw`^ ${LEAD}${NAME}(?=(?:is|was|got|gets|out|hit|eliminated|dead|gone|tagged|bounced|to|into|goes|went|moves|moved|runs|ran|at|in|took|takes) )`),
  new RegExp(String.raw` by ${NAME}$`),
  new RegExp(String.raw` (?:penalty|flag) on ${NAME}$`),
];

export interface Near {
  p: VoicePlayer;
  at: number;
  /** The word as heard. */
  heard: string;
}

/** `text`: lower case, no punctuation, a space at each end. `taken`: where players were already found by name. */
export function nearNames(text: string, players: VoicePlayer[], taken: number[], notNames: Set<string>): Near[] {
  const out: Near[] = [];
  for (const slot of SLOTS) {
    const m = text.match(slot);
    if (!m) continue;
    const at = m.index! + m[0].length - m[1].length;
    const heard = m[1].trim();
    if (taken.some((t) => t >= at && t < at + m[1].length)) continue;
    if (heard.split(' ').some((w) => PLAIN.has(w) || notNames.has(w))) continue;
    const gaps = players
      .map((p) => ({ p, gap: Math.min(...[p.name, ...p.name.split(/\s+/)].filter((n) => soundKey(n).length >= 4).map((n) => soundGap(heard, n) / (soundKey(n).length > 5 ? MAX_GAP : MAX_GAP_SHORT))) }))
      .sort((a, b) => a.gap - b.gap);
    const [best, next] = gaps;
    if (!best || best.gap > 1 || (next && next.gap - best.gap < CLEAR_BY / MAX_GAP)) continue;
    if (!out.some((n) => n.p === best.p)) out.push({ p: best.p, at, heard });
  }
  return out;
}
