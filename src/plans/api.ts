import { LOGISTICS } from '../lib/logistics.ts';
import { cleanInfo, cleanList, type PlanBody, type PlanInfo, type PlanList } from './format.ts';

/** no: signed out, not allowed, refused, or a clash. away: no signal, or the team's app is having trouble, so try later. */
export type Answer<T> =
  | { ok: true; value: T }
  | { ok: false; status: number; error: string; plan?: PlanInfo | null }
  | { ok: false; status: 0; error: ''; plan?: undefined };

const away = { ok: false, status: 0, error: '' } as const;

export interface PlansApi {
  list: () => Promise<Answer<PlanList>>;
  get: (id: string) => Promise<Answer<{ plan: PlanInfo; data: unknown }>>;
  put: (id: string, body: PlanBody) => Promise<Answer<PlanInfo>>;
  remove: (id: string, base: number) => Promise<Answer<PlanList>>;
}

export function plansApi(ask: typeof fetch = (...a) => fetch(...a), base = LOGISTICS): PlansApi {
  async function call<T>(path: string, read: (body: Record<string, unknown>) => T | null, init: RequestInit = {}, wait = 15_000): Promise<Answer<T>> {
    try {
      const res = await ask(base + 'api/plans' + path, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(wait), ...init });
      const body = await res.json().catch(() => null);
      if (res.ok) {
        const value = body && read(body);
        return value ? { ok: true, value } : away; // an answer that isn't a plan (a Wi-Fi sign-in page) counts as no signal
      }
      if (res.status >= 500 || res.status === 429) return away;
      return { ok: false, status: res.status, error: typeof body?.error === 'string' ? body.error.slice(0, 200) : '', plan: cleanInfo(body?.plan) };
    } catch {
      return away;
    }
  }
  const at = (id: string) => '/' + encodeURIComponent(id);
  return {
    list: () => call('', cleanList),
    get: (id) =>
      call(at(id), (b) => {
        const plan = cleanInfo(b.plan);
        return plan && { plan, data: (b.plan as { data?: unknown }).data };
      }, {}, 60_000),
    put: (id, body) => call(at(id), (b) => cleanInfo(b.plan), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, 60_000),
    remove: (id, v) => call(`${at(id)}?base=${v}`, cleanList, { method: 'DELETE' }),
  };
}
