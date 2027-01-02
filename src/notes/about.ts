// What a quick note is about: a bunker, a shot, or a zone on a layout. Pure rules, tested in about.test.ts.
import { sentMarks } from '../lib/layerShare';
import { layerInfo } from '../lib/marks.ts';
import type { BunkerType, Layout, LayoutNote, NoteAbout } from '../lib/types';
import type { Breakout, BreakoutStep } from '../track/types';

/** The tag for something on the field, or undefined when it isn't there. */
export function aboutOf(layout: Layout, library: BunkerType[], kind: NoteAbout['kind'], id: string): NoteAbout | undefined {
  if (kind === 'bunker') {
    const b = layout.bunkers.find((x) => x.id === id);
    return b && { kind, id, name: b.name?.trim() || library.find((t) => t.id === b.typeId)?.name || 'Bunker', type: b.typeId };
  }
  if (kind === 'shot') {
    const m = layout.marks?.find((x) => x.id === id);
    return m && { kind, id, name: m.name?.trim() || layerInfo(m.layer).one, type: m.layer };
  }
  const z = layout.zones.find((x) => x.id === id);
  return z && { kind, id, name: z.name || 'Zone' };
}

/** The thing a note is about as it is now, wherever it was moved to. Undefined once it's gone: a note never lands on something else. */
export function aboutNow(layout: Layout, library: BunkerType[], a: NoteAbout): NoteAbout | undefined {
  const now = aboutOf(layout, library, a.kind, a.id);
  return now && now.type === a.type ? now : undefined;
}

/** What a note's tag says. */
export function aboutText(layout: Layout, library: BunkerType[], a: NoteAbout): string {
  return aboutNow(layout, library, a)?.name ?? `Was on ${a.name}`;
}

/** Where to draw a dot: one for each thing with a note, however many it has. */
export function noteDots(layout: Layout, library: BunkerType[]): Array<{ id: string; x: number; y: number }> {
  const dots = new Map<string, { id: string; x: number; y: number }>();
  for (const { about: a } of layout.notes ?? []) {
    if (!a || dots.has(a.id) || !aboutNow(layout, library, a)) continue;
    const at = spotOf(layout, a);
    if (at) dots.set(a.id, { id: a.id, ...at });
  }
  return [...dots.values()];
}

function spotOf(layout: Layout, a: NoteAbout): { x: number; y: number } | undefined {
  if (a.kind === 'bunker') {
    const b = layout.bunkers.find((x) => x.id === a.id);
    return b && { x: b.x, y: b.y };
  }
  const p = (a.kind === 'shot' ? layout.marks?.find((x) => x.id === a.id) : layout.zones.find((x) => x.id === a.id))?.points;
  if (!p || p.length < 2) return undefined;
  // A line's dot sits at its start, where the shooter or runner is. A zone's sits in its middle.
  if (a.kind === 'shot') return { x: p[0], y: p[1] };
  const n = p.length / 2;
  return { x: p.reduce((s, v, i) => (i % 2 ? s : s + v), 0) / n, y: p.reduce((s, v, i) => (i % 2 ? s + v : s), 0) / n };
}

/** A list with this note added, or changed in place. A note with no words is taken out. */
export function withNote<N extends Pick<LayoutNote, 'id' | 'text'>>(list: N[], n: N): N[] {
  if (!n.text.trim()) return list.filter((x) => x.id !== n.id);
  return list.some((x) => x.id === n.id) ? list.map((x) => (x.id === n.id ? n : x)) : [...list, n];
}

/** What a note from a file is about, checked, or undefined. */
export function cleanAbout(v: unknown): NoteAbout | undefined {
  if (!v || typeof v !== 'object' || !('kind' in v && 'id' in v && 'name' in v) || !(v.kind === 'bunker' || v.kind === 'shot' || v.kind === 'zone') || typeof v.id !== 'string' || typeof v.name !== 'string') return undefined;
  return { kind: v.kind, id: v.id.slice(0, 100), name: v.name.slice(0, 80), ...('type' in v && typeof v.type === 'string' && { type: v.type.slice(0, 60) }) };
}

/** A layout as it may leave this device: with the team's notes, and never the ones just for you, or the event's own. */
export const toShare = <L extends Pick<Layout, 'marks' | 'notes' | 'event'>>(l: L) => ({ ...l, marks: sentMarks(l.marks), notes: (l.notes ?? []).filter((n) => n.team), event: l.event && { ...l.event, notes: undefined } });

/** What's drawn in a step of a breakout. Anything new in a step is named here first: true goes along when it's sent. */
const DRAWN: Record<keyof BreakoutStep, boolean> = { beat: true, x: true, y: true, path: true, shots: true, marks: true, tx: true, ty: true, shooting: true, fire: true, burst: true };
/** A breakout as it may leave this device: as it's drawn, without the layout it's on, whose it is, or any words kept in it. */
export const breakoutToShare = ({ id, name, slots, own }: Breakout) => ({
  id,
  name,
  slots: slots.map(({ label, steps }) => ({ label, steps: steps.map((s) => Object.fromEntries(Object.entries(s).filter(([k]) => DRAWN[k as keyof BreakoutStep])) as unknown as BreakoutStep) })),
  ...(own !== undefined && { own }),
});
