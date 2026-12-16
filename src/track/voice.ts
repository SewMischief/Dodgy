// Voice entry: the iPad's own speech recognition (built into Safari, free, no keys), matched against
// a small vocabulary: player names and numbers, bunker and zone names, and a few action words.

import type { BunkerType, Layout } from '../lib/types';
import { displayName, typeById } from '../lib/library';
import type { Phase, TeamKey } from './types';

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

export function voiceSupported(): boolean {
  const w = window as unknown as Record<string, unknown>;
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function makeRecognizer(): Rec | null {
  const w = window as unknown as Record<string, new () => Rec>;
  const C = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!C) return null;
  const r = new C();
  r.lang = 'en-US';
  r.continuous = true;
  r.interimResults = true;
  return r;
}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** "number twelve" -> "number 12", "twenty three" -> "23". */
export function wordsToDigits(text: string): string {
  const toks = text.toLowerCase().replace(/[-]/g, ' ').split(/\s+/);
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
  return out.join(' ');
}

export interface VoicePlayer {
  team: TeamKey;
  player: string;
  number: string;
  name: string;
  alive: boolean;
}

export interface VoicePlace {
  name: string;
  x: number;
  y: number;
}

export type VoiceCommand =
  | { kind: 'out'; who?: VoicePlayer; by?: VoicePlayer }
  | { kind: 'penalty'; who?: VoicePlayer }
  | { kind: 'move'; who?: VoicePlayer; to: VoicePlace; shooting: boolean }
  | { kind: 'phase'; phase: Phase }
  | { kind: 'nextBeat' }
  | { kind: 'undo' }
  | { kind: 'shotBy'; by: VoicePlayer };

export function placesFrom(layout: Layout | null | undefined, library: BunkerType[]): VoicePlace[] {
  if (!layout) return [];
  const out: VoicePlace[] = [];
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t || t.shape === 'startbase') continue;
    if (b.name?.trim()) out.push({ name: b.name.trim().toLowerCase(), x: b.x, y: b.y });
  }
  for (const z of layout.zones) {
    if (!z.name.trim()) continue;
    let x = 0;
    let y = 0;
    const n = z.points.length / 2;
    for (let i = 0; i < z.points.length; i += 2) {
      x += z.points[i];
      y += z.points[i + 1];
    }
    out.push({ name: z.name.trim().toLowerCase(), x: x / n, y: y / n });
  }
  // Bunker type names ("snake", "dorito") only when that name is unique on the field.
  const counts = new Map<string, VoicePlace[]>();
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t || t.shape === 'startbase' || b.name?.trim()) continue;
    const k = displayName(b, t).toLowerCase();
    counts.set(k, [...(counts.get(k) ?? []), { name: k, x: b.x, y: b.y }]);
  }
  for (const [, list] of counts) if (list.length === 1) out.push(list[0]);
  return out;
}

/** Find players mentioned, in the order they were said. */
function findPlayers(text: string, players: VoicePlayer[], teamNames: Record<TeamKey, string>): Array<{ p: VoicePlayer; at: number }> {
  const found: Array<{ p: VoicePlayer; at: number }> = [];
  const team: TeamKey | undefined = /\bblue\b/.test(text) || text.includes(teamNames.A.toLowerCase()) ? 'A' : /\borange\b/.test(text) || text.includes(teamNames.B.toLowerCase()) ? 'B' : undefined;
  // Numbers.
  for (const m of text.matchAll(/\b(\d{1,3})\b/g)) {
    const cands = players.filter((p) => p.number === m[1]);
    if (!cands.length) continue;
    const pick = cands.find((p) => p.team === team) ?? cands.find((p) => p.alive) ?? cands[0];
    found.push({ p: pick, at: m.index ?? 0 });
  }
  // Names (first or last name, or full name).
  for (const p of players) {
    const parts = p.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
    for (const w of [p.name.toLowerCase(), ...parts]) {
      const i = w ? text.search(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)) : -1;
      if (i >= 0) {
        if (!found.some((f) => f.p === p)) found.push({ p, at: i });
        break;
      }
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

export function parseVoice(raw: string, players: VoicePlayer[], places: VoicePlace[], teamNames: Record<TeamKey, string>): VoiceCommand[] {
  const text = ' ' + wordsToDigits(raw).replace(/[.,!?]/g, ' ') + ' ';
  const cmds: VoiceCommand[] = [];
  if (/\b(undo|scratch that)\b/.test(text)) return [{ kind: 'undo' }];
  if (/\bnext (beat|moment)\b/.test(text)) cmds.push({ kind: 'nextBeat' });
  if (/\bmid ?game\b/.test(text)) cmds.push({ kind: 'phase', phase: 1 });
  else if (/\bclose ?out\b/.test(text)) cmds.push({ kind: 'phase', phase: 2 });
  else if (/\bbreak ?out\b/.test(text) && !/\b(out|hit|eliminated)\b/.test(text.replace(/break ?out/g, ''))) cmds.push({ kind: 'phase', phase: 0 });

  const ps = findPlayers(text, players, teamNames);
  const byIdx = text.search(/\b(shot by|by|from)\b/);
  const who = ps.find((f) => byIdx < 0 || f.at < byIdx)?.p;
  const by = byIdx >= 0 ? ps.find((f) => f.at > byIdx)?.p : undefined;

  if (/\b(out|hit|eliminated|dead|gone)\b/.test(text.replace(/break ?out|close ?out/g, ''))) {
    cmds.push({ kind: 'out', who, by });
    return cmds;
  }
  if (/\b(penalty|flag|flagged)\b/.test(text)) {
    cmds.push({ kind: 'penalty', who });
    return cmds;
  }
  if (by && !who) {
    cmds.push({ kind: 'shotBy', by });
    return cmds;
  }
  // Longest place name said wins ("snake 1" beats "snake").
  const place = places.filter((pl) => text.includes(' ' + wordsToDigits(pl.name) + ' ') || text.includes(' ' + pl.name + ' ')).sort((a, b) => b.name.length - a.name.length)[0];
  if (place) cmds.push({ kind: 'move', who, to: place, shooting: /\b(shooting|firing|laning|lane)\b/.test(text) });
  return cmds;
}
