// A layout's part of a team plan: bunkers, zones, lines, our breakouts, and team notes. Personal notes, the traced photo,
// the weather, and the event's details stay on the device.
import { cleanBunkers, cleanMarks, cleanNotes, cleanZones } from '../lib/importCheck';
import { plainMarks } from '../lib/marks';
import { creditMarks } from '../lib/layerShare';
import { cleanStartBoxes } from '../lib/startBoxes';
import { deleteLayout, loadLayout, loadSettings, newId, saveLayout } from '../lib/store';
import type { Layout } from '../lib/types';
import { checkMade, made } from '../lib/version';
import { breakoutToShare } from '../notes/about';
import { layoutKey } from '../slides/spot';
import { cleanBreakouts, isObj } from '../track/breakoutFile';
import { isOurs, loadOurs } from '../track/ours';
import { isPlanBreakout, loadBreakouts, saveBreakouts } from '../track/store';
import { gameSkips, hasSkip, without, type Content } from './parts';
import type { Fields } from './sync';

let me = '';

export const fields: Fields = {
  async read(id) {
    const l = await loadLayout(id);
    if (!l) return undefined;
    me = (await loadSettings().catch(() => null))?.myName?.trim() ?? '';
    const content: Content = {
      bunkers: l.bunkers,
      ...(l.startBoxes && { startBoxes: l.startBoxes }),
      zones: l.zones,
      marks: plainMarks(l.marks),
      notes: (l.notes ?? []).filter((n) => n.team),
      breakouts: (await loadOurs(id)).map(breakoutToShare),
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
    const here = (await loadBreakouts(id)).filter((b) => !isPlanBreakout(b));
    // How often Play's computer players run one is this device's own.
    const ai = new Map(here.map((b) => [b.id, b.ai]));
    if (breakouts.length || old) await saveBreakouts(id, [...breakouts.map((b) => ({ ...b, layoutId: id, ...(ai.get(b.id) !== undefined && { ai: ai.get(b.id) }), updatedAt: now })), ...here.filter((b) => !isOurs(b))]);
  },
  async remove(id) {
    await deleteLayout(id);
    await saveBreakouts(id, []);
  },
  newId,
  open(data) {
    if (!isObj(data) || !Array.isArray(data.bunkers)) throw new Error('It isn’t a Dodgy plan.');
    checkMade(data);
    const startBoxes = cleanStartBoxes(data.startBoxes);
    return {
      bunkers: cleanBunkers(data.bunkers),
      ...(startBoxes && { startBoxes }),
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
