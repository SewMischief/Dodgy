// Team plans, the format shared with the team's private app (Logistics), v1.5 as agreed Dec 26, 2026.
// Everything that comes back is checked here before Dodgy uses it.
import { drawnSteps, RELEASE } from '../lib/version.ts';

/** view: open plans. send: also send your own. game: also change the Game plan. Set per person in Logistics. */
export type Level = 'view' | 'send' | 'game';

/** A plan as the list shows it, without its drawing. */
export interface PlanInfo {
  /** Made on the device that first sent it. An id that was removed is never used again. */
  id: string;
  /** The field it's for: the same on every device, unlike a layout's own id (see sync.ts). */
  layout: string;
  layoutName: string;
  /** The bunkers' fingerprint (layoutKey in slides/spot.ts). It can change as the plan is saved again. */
  layoutVersion: string;
  name: string;
  /** The oldest Dodgy that can open it, like 3.72. */
  needs: string;
  /** The team's one Game plan for this field. */
  game: boolean;
  version: number;
  /** Who saved it last. */
  by: string;
  byId: string;
  at: number;
}

export interface PlanList {
  level: Level;
  /** The signed-in person's id, the same value as a plan's byId. */
  me: string;
  plans: PlanInfo[];
}

/** What a save sends. */
export interface PlanBody {
  layout: string;
  layoutName: string;
  layoutVersion: string;
  name: string;
  needs: string;
  data: unknown;
  /** The version this save started from; 0 for a new plan. */
  base: number;
  /** Only for a new Game plan. */
  game?: true;
}

/** The first Dodgy that reads this kind of plan. Raise it only when an older one couldn't open what we send. */
export const NEEDS = '3.72';
/** The first Dodgy that knows drawn routes, several shots, and steps nobody waits for. An older one would drop them quietly. */
export const NEEDS_STEPS = '3.87';
/** The first Dodgy that knows lobbed lanes. An older one would draw them flat, through what they go over. */
export const NEEDS_LOB = '5.08';
/** The oldest Dodgy that opens all of this plan. */
export function needsOf(data: unknown): string {
  if (!isObj(data)) return NEEDS;
  if (Array.isArray(data.marks) && data.marks.some((m) => isObj(m) && m.lob === true)) return NEEDS_LOB;
  return drawnSteps(data.breakouts) ? NEEDS_STEPS : NEEDS;
}
export const MAX = { layout: 80, layoutName: 200, layoutVersion: 80, name: 60, data: 1_000_000 };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export function cleanInfo(v: unknown): PlanInfo | null {
  if (!isObj(v) || typeof v.id !== 'string' || !/^[\w-]{1,64}$/.test(v.id) || typeof v.layout !== 'string' || !Number.isInteger(v.version)) return null;
  return {
    id: v.id,
    layout: v.layout.slice(0, MAX.layout),
    layoutName: text(v.layoutName, MAX.layoutName) || 'A field',
    layoutVersion: text(v.layoutVersion, MAX.layoutVersion),
    name: text(v.name, MAX.name) || 'Plan',
    needs: text(v.needs, 12),
    game: v.game === true,
    version: v.version as number,
    by: text(v.by, 100) || 'Someone',
    byId: text(v.byId, 200),
    at: typeof v.at === 'number' && Number.isFinite(v.at) ? v.at : 0,
  };
}

export function cleanList(v: unknown): PlanList | null {
  if (!isObj(v) || !Array.isArray(v.plans) || typeof v.me !== 'string') return null;
  const level: Level = v.level === 'game' || v.level === 'send' ? v.level : 'view';
  return { level, me: v.me, plans: v.plans.map(cleanInfo).filter((p): p is PlanInfo => !!p) };
}

/** Whether a plan needs a newer Dodgy than this one: 3.100 is newer than 3.72, so each part is compared as a number. */
export function tooNew(needs: string, mine = RELEASE): boolean {
  const parts = (s: string) => s.replace(/^v/, '').split('.').map((n) => Number(n) || 0);
  const [a, b] = [parts(needs), parts(mine)];
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return false;
}

/** Your own plan is one you saved last, and never the Game plan, which anyone at the game level may have saved. */
export const isMine = (p: Pick<PlanInfo, 'game' | 'byId'>, me: string) => !p.game && p.byId === me;
export const canChange = (p: Pick<PlanInfo, 'game' | 'byId'>, who: { me: string; level: Level }) => (p.game ? who.level === 'game' : who.level !== 'view' && p.byId === who.me);

/** A short mark that changes when anything in a plan does, whatever order its parts were saved in. */
export function hashOf(v: unknown): string {
  const sorted = JSON.stringify(v, (_k, x) => (isObj(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < sorted.length; i++) {
    const c = sorted.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
}
