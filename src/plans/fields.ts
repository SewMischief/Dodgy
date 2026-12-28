// A layout's part of a team plan: bunkers, zones, lines, our breakouts, and team notes. Personal notes, the traced photo,
// the weather, and the event's details stay on the device.
import { cleanBunkers, cleanMarks, cleanNotes, cleanZones } from '../lib/importCheck';
import { creditMarks } from '../lib/layerShare';
import { deleteLayout, loadLayout, loadSettings, newId, saveLayout } from '../lib/store';
import type { Layout } from '../lib/types';
import { checkMade, made } from '../lib/version';
import { layoutKey } from '../slides/spot';
import { isPlanBreakout, loadBreakouts, saveBreakouts } from '../track/store';
import type { Breakout, BreakoutStep } from '../track/types';
import { gameSkips, hasSkip, without, type Content } from './parts';
import type { Fields } from './sync';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 10_000;

/** Other teams' breakouts are scouting, not our plan. */
const ours = (b: Breakout) => !isPlanBreakout(b) && !b.team;

const part = (v: unknown): v is number => num(v) && v >= 0 && v <= 1;

/** One step of a breakout. Anything new saved in a step has to be added here, or team plans drop it. */
export function cleanStep(t: unknown): BreakoutStep[] {
  if (!isObj(t) || !num(t.beat) || !num(t.x) || !num(t.y)) return [];
  const shots = Array.isArray(t.shots)
    ? t.shots.slice(0, 50).flatMap((s) => (isObj(s) && part(s.a) && part(s.b) && num(s.tx) && num(s.ty) ? [{ a: s.a, b: s.b, tx: s.tx, ty: s.ty, ...(s.still === true && { still: true }) }] : []))
    : [];
  return [{
    beat: t.beat,
    x: t.x,
    y: t.y,
    ...(Array.isArray(t.path) && t.path.length > 3 && t.path.length % 2 === 0 && t.path.length <= 2000 && t.path.every(num) && { path: t.path as number[] }),
    ...(shots.length > 0 && { shots }),
    ...(num(t.tx) && num(t.ty) && { tx: t.tx, ty: t.ty }),
    ...(typeof t.shooting === 'boolean' && { shooting: t.shooting }),
    ...(typeof t.fire === 'boolean' && { fire: t.fire }),
    ...(Array.isArray(t.burst) && t.burst.length <= 50 && t.burst.every(num) && { burst: t.burst as number[] }),
  }];
}

export function cleanBreakouts(v: unknown): Content['breakouts'] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 200).flatMap((b) => {
    if (!isObj(b) || typeof b.id !== 'string' || !Array.isArray(b.slots)) return [];
    const slots = b.slots.slice(0, 5).flatMap((s) => {
      if (!isObj(s) || !Array.isArray(s.steps)) return [];
      const steps = s.steps.slice(0, 100).flatMap(cleanStep);
      return [{ label: typeof s.label === 'string' ? s.label.slice(0, 100) : '', steps }];
    });
    return [{ id: b.id.slice(0, 100), name: typeof b.name === 'string' ? b.name.slice(0, 200) : 'Breakout', slots, ...(typeof b.own === 'boolean' && { own: b.own }) }];
  });
}

let me = '';

export const fields: Fields = {
  async read(id) {
    const l = await loadLayout(id);
    if (!l) return undefined;
    me = (await loadSettings().catch(() => null))?.myName?.trim() ?? '';
    const content: Content = {
      bunkers: l.bunkers,
      zones: l.zones,
      marks: l.marks ?? [],
      notes: (l.notes ?? []).filter((n) => n.team),
      breakouts: (await loadBreakouts(id)).filter(ours).map(({ id, name, slots, own }) => ({ id, name, slots, ...(own !== undefined && { own }) })),
    };
    return { name: l.name, fingerprint: l.bunkers.length ? layoutKey(l) : '', content };
  },
  personal: async (id) => !!(await loadLayout(id))?.notes?.some((n) => !n.team),
  async write(id, name, content, notesOf) {
    const { breakouts, ...drawn } = content as Content;
    const old = await loadLayout(id);
    const now = Date.now();
    const personal = ((notesOf ? await loadLayout(notesOf) : old)?.notes ?? []).filter((n) => !n.team);
    const l: Layout = { id, createdAt: now, ...old, ...drawn, name, updatedAt: now, savedAt: now, notes: [...personal, ...drawn.notes] };
    await saveLayout(l);
    const others = (await loadBreakouts(id)).filter((b) => !isPlanBreakout(b) && !ours(b));
    if (breakouts.length || old) await saveBreakouts(id, [...breakouts.map((b) => ({ ...b, layoutId: id, updatedAt: now })), ...others]);
  },
  async remove(id) {
    await deleteLayout(id);
    await saveBreakouts(id, []);
  },
  newId,
  open(data) {
    if (!isObj(data) || !Array.isArray(data.bunkers)) throw new Error('It isn’t a Dodgy plan.');
    checkMade(data);
    return {
      bunkers: cleanBunkers(data.bunkers),
      zones: cleanZones(data.zones),
      marks: cleanMarks(data.marks),
      notes: cleanNotes(data.notes),
      breakouts: cleanBreakouts(data.breakouts),
    } satisfies Content;
  },
  has: (content, what) => hasSkip(content as Content, what),
  gameSkips: (content, out, fromOwn) => gameSkips(content as Content, out, fromOwn),
  without: (content, out, keep) => without(content as Content, out, keep as Content | undefined),
  pack(content) {
    const c = content as Content;
    return { v: 1, made: made(), ...c, marks: creditMarks(c.marks, me) };
  },
};
