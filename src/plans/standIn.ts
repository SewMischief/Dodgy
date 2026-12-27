// A stand-in for the team's app, for the tests: it answers /api/plans the way format v1.5 says (docs in format.ts).
// The real one is never contacted by a test.
import type { Level, PlanBody, PlanInfo } from './format.ts';

interface Kept extends PlanInfo {
  data: unknown;
  /** The save that made this version, to know it again. */
  save: string;
}
export interface Person {
  id: string;
  name: string;
  level: Level;
}

export function standIn() {
  const plans = new Map<string, Kept>();
  const removed = new Set<string>();
  let clock = Date.now() - 60_000;
  const show = ({ data: _d, save: _s, ...p }: Kept): PlanInfo => p;
  const list = (who: Person) => ({ level: who.level, me: who.id, plans: [...plans.values()].map(show) });
  const no = (status: number, error: string, more = {}) => ({ status, body: { error, ...more } });

  /** One call, as `who` (null = signed out). */
  function answer(who: Person | null, method: string, url: string, sent?: string): { status: number; body: unknown } {
    const u = new URL(url);
    const id = decodeURIComponent(u.pathname.split('/')[3] ?? '');
    if (!who) return no(401, 'Sign in first.');
    if (!id) return { status: 200, body: list(who) };
    const p = plans.get(id);
    if (method === 'GET') return p ? { status: 200, body: { plan: { ...show(p), data: p.data } } } : no(404, 'That plan was removed.');
    if (who.level === 'view') return no(403, 'You can’t send plans yet.');
    if (method === 'DELETE') {
      if (!p) return { status: 200, body: list(who) };
      if (p.game ? who.level !== 'game' : p.byId !== who.id) return no(403, 'That isn’t your plan.');
      if (Number(u.searchParams.get('base')) !== p.version) return no(409, 'It changed.', { plan: show(p) });
      plans.delete(id);
      removed.add(id);
      return { status: 200, body: list(who) };
    }
    if ((sent ?? '').length > 1_048_576) return no(413, 'That plan is too big.');
    const b = JSON.parse(sent ?? '{}') as PlanBody;
    const save = who.id + sent;
    if (p?.save === save) return { status: 200, body: { plan: show(p) } };
    if (removed.has(id)) return no(409, 'That plan was removed.', { plan: null });
    if ((p?.version ?? 0) !== b.base) return no(409, 'Someone saved it first.', { plan: p ? show(p) : null });
    if (p ? p.game && who.level !== 'game' : b.game && who.level !== 'game') return no(403, 'You can’t change the Game plan.');
    if (p && !p.game && p.byId !== who.id) return no(403, 'That isn’t your plan.');
    if (p && p.layout !== b.layout) return no(400, 'A plan can’t move to another layout.');
    if (!b.layout || b.layout.length > 80 || !b.name || b.name.length > 60 || !b.layoutVersion || !b.needs || !b.data || typeof b.data !== 'object') return no(400, 'Something is missing.');
    const there = b.game && !p && [...plans.values()].find((x) => x.game && x.layout === b.layout);
    if (there) return no(409, 'There is a Game plan already.', { plan: show(there) });
    clock += 1000;
    const { base: _b, game: _g, ...rest } = b;
    const next: Kept = { ...rest, id, game: p?.game ?? !!b.game, version: (p?.version ?? 0) + 1, by: who.name, byId: who.id, at: clock, save };
    plans.set(id, next);
    return { status: 200, body: { plan: show(next) } };
  }
  return { answer, plans };
}
