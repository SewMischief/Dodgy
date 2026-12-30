// Talk, type, or attach (Plan B step 3a): notes on a game's timeline. A note is a voice clip (with the words the
// phone heard offline) or text (typed, pasted, or from a text file). Spoken calls become tracked actions only after
// the person checks them (src/track/VoiceCheck.tsx); the clip and its words always stay.
// Pure rules here; src/track/gameNotesStore.ts saves them.

export interface GameNote {
  id: string;
  kind: 'clip' | 'text';
  matchId: string;
  /** The point it belongs to, and where in it (phase and beat). */
  pointId: string;
  phase: number;
  beat: number;
  /** When it was made (phone clock). */
  at: number;
  /** The words: what the phone heard, as fixed by the person. */
  text?: string;
  /** What the phone's own listening heard, word for word, before any fix (kept for honesty). */
  heard?: string;
  /** A general note about the whole point (said or typed at its end) or the whole game. Match notes have no point. */
  general?: 'point' | 'match';
  /** The player it's about: the one selected on the field when it was made (name as shown then). */
  who?: string;
  /** Its calls still wait to be checked. `sel`: the player picked while it was made, for a call that names no one. */
  check?: { sel?: string };
  /** Clips only: length, type, and size of the audio. */
  ms?: number;
  mime?: string;
  bytes?: number;
  /** Keep this clip whatever the cleanup does. */
  pinned?: boolean;
  /** Packed into a Close out, so its audio is safe in the archive. */
  packed?: boolean;
  /** Its audio was cleared from this device to save space (it stays in the Close out). */
  cleared?: boolean;
}

/** A note as it goes in a file. */
export interface PackedNote {
  note: GameNote;
  audio?: string;
}

export const NOTES_INDEX = 'gamenotes:index';
export const CLIP_PREFIX = 'gamenotes:clip:';
export const clipKey = (id: string) => CLIP_PREFIX + id;
export const isClipKey = (k: string) => k.startsWith(CLIP_PREFIX);

/** Speech quality: about 24 kbps keeps a coach's weekend near 20 MB instead of about 75 MB. */
export const SPEECH_BPS = 24000;

/** The first recording type this browser can make (Safari: mp4/AAC; Chrome on Android: webm/Opus). */
export function pickMime(supported: (m: string) => boolean): string | undefined {
  return ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((m) => {
    try {
      return supported(m);
    } catch {
      return false;
    }
  });
}

/** A game's notes, in timeline order (point, then phase and beat, then time made). */
export function notesFor(all: GameNote[], matchId: string, pointId?: string): GameNote[] {
  return all.filter((n) => n.matchId === matchId && (!pointId || n.pointId === pointId)).sort((a, b) => a.phase - b.phase || a.beat - b.beat || a.at - b.at);
}

/** A game's notes whose calls still wait to be checked, oldest first. One with no words and no sound has none. */
export function toCheck(all: GameNote[], matchId: string): GameNote[] {
  return all.filter((n) => n.matchId === matchId && n.check && (n.text || n.heard || (n.kind === 'clip' && !n.cleared))).sort((a, b) => a.at - b.at);
}

/** Bytes of audio still on this device. */
export const clipBytes = (all: GameNote[]) => all.reduce((s, n) => s + (n.kind === 'clip' && !n.cleared ? (n.bytes ?? 0) : 0), 0);

/**
 * Old audio cleanup: clips already packed in a Close out can go without asking; any other clip asks first, so a
 * Close out never loses one. Pinned clips always stay.
 */
export function cleanupPlan(all: GameNote[]): { free: GameNote[]; ask: GameNote[] } {
  const live = all.filter((n) => n.kind === 'clip' && !n.cleared && !n.pinned);
  return { free: live.filter((n) => n.packed), ask: live.filter((n) => !n.packed) };
}

/** A file someone attaches: text files become text notes, audio files become clips, anything else is refused. */
export function attachKind(file: { type: string; name: string }): 'text' | 'clip' | undefined {
  if (file.type.startsWith('audio/') || /\.(m4a|mp3|aac|wav|webm|ogg|opus|caf)$/i.test(file.name)) return 'clip';
  if (file.type.startsWith('text/') || /\.(txt|md|text)$/i.test(file.name)) return 'text';
  return undefined;
}

/** Biggest attached voice file we keep (a long voice memo); bigger ones would bloat backups. */
export const MAX_ATTACH_BYTES = 15 * 1024 * 1024;

/** Backups can leave the audio out (smaller file); the notes and their words always stay. */
export function withoutClips<T>(entries: Array<[string, T]>): Array<[string, T]> {
  return entries.filter(([k]) => !isClipKey(k));
}

/** Checks notes from a file someone sent: a bad one is dropped, and audio must really be audio. */
export function cleanNotes(raw: unknown): PackedNote[] {
  if (!Array.isArray(raw)) return [];
  const out: PackedNote[] = [];
  for (const x of raw.slice(0, 5000)) {
    const n = (x as { note?: GameNote })?.note;
    const a = (x as { audio?: unknown })?.audio;
    if (!n || typeof n.id !== 'string' || typeof n.matchId !== 'string' || typeof n.pointId !== 'string' || (n.kind !== 'clip' && n.kind !== 'text')) continue;
    const note: GameNote = {
      id: n.id, kind: n.kind, matchId: n.matchId, pointId: n.pointId,
      phase: Number(n.phase) || 0, beat: Number(n.beat) || 0, at: Number(n.at) || 0,
      text: typeof n.text === 'string' ? n.text.slice(0, 20000) : undefined,
      heard: typeof n.heard === 'string' ? n.heard.slice(0, 20000) : undefined,
      who: typeof n.who === 'string' ? n.who.slice(0, 200) : undefined,
      general: n.general === 'point' || n.general === 'match' ? n.general : undefined,
      ms: Number(n.ms) || undefined, mime: typeof n.mime === 'string' ? n.mime : undefined, bytes: Number(n.bytes) || undefined,
      pinned: n.pinned === true || undefined, packed: true,
    };
    out.push({ note, audio: typeof a === 'string' && a.startsWith('data:audio/') ? a : undefined });
  }
  return out;
}
