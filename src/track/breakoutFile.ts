// Our saved breakouts in what's sent: a team plan or a layout file. Whatever comes in is checked first.
import { newId } from '../lib/store';
import { isPlanBreakout, loadBreakouts, saveBreakouts } from './store';
import { FAN, MARKS, type Mark, tidy } from './runs';
import type { Breakout, BreakoutStep } from './types';

export type SentBreakout = Omit<Breakout, 'layoutId' | 'updatedAt'>;

export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 10_000;

const part = (v: unknown): v is number => num(v) && v >= 0 && v <= 1;

/** One step of a breakout. Anything new saved in a step has to be added here, or team plans and layout files drop it. */
export function cleanStep(t: unknown): BreakoutStep[] {
  if (!isObj(t) || !num(t.beat) || !num(t.x) || !num(t.y)) return [];
  const shots = Array.isArray(t.shots)
    ? t.shots.slice(0, 50).flatMap((s) => (isObj(s) && part(s.a) && part(s.b) && num(s.tx) && num(s.ty) ? [{ a: s.a, b: s.b, tx: s.tx, ty: s.ty, ...(s.still === true && { still: true, ...(num(s.secs) && s.secs >= 0.1 && s.secs <= 10 && { secs: s.secs }) }), ...(num(s.fan) && s.fan >= FAN.least && s.fan <= FAN.most && { fan: s.fan }) }] : []))
    : [];
  const marks = Array.isArray(t.marks) ? t.marks.slice(0, 50).flatMap((m): Mark[] => (isObj(m) && MARKS.includes(m.k as Mark['k']) && part(m.at) ? [{ k: m.k as Mark['k'], at: m.at }] : [])) : [];
  return [{
    beat: t.beat,
    x: t.x,
    y: t.y,
    ...(Array.isArray(t.path) && t.path.length > 3 && t.path.length % 2 === 0 && t.path.length <= 2000 && t.path.every(num) && { path: t.path as number[] }),
    ...(shots.length > 0 && { shots }),
    ...tidy(marks),
    ...(num(t.tx) && num(t.ty) && { tx: t.tx, ty: t.ty }),
    ...(typeof t.shooting === 'boolean' && { shooting: t.shooting }),
    ...(typeof t.fire === 'boolean' && { fire: t.fire }),
    ...(Array.isArray(t.burst) && t.burst.length <= 50 && t.burst.every(num) && { burst: t.burst as number[] }),
  }];
}

export function cleanBreakouts(v: unknown): SentBreakout[] {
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

/** Puts a file's breakouts on a field. One already there isn't added again, and one that changed comes in beside it. */
export async function addBreakouts(layoutId: string, sent: unknown): Promise<void> {
  const mine = (await loadBreakouts(layoutId)).filter((b) => !isPlanBreakout(b));
  const drawn = (b: SentBreakout) => JSON.stringify(cleanBreakouts([b])[0]?.slots);
  const have = new Set(mine.map(drawn));
  const ids = new Set(mine.map((b) => b.id));
  const fresh = cleanBreakouts(sent).filter((b) => !have.has(drawn(b)));
  if (!fresh.length) return;
  const now = Date.now();
  await saveBreakouts(layoutId, [...mine, ...fresh.map((b) => ({ ...b, id: ids.has(b.id) ? newId() : b.id, layoutId, updatedAt: now }))]);
}
