import { LOGISTICS } from './logistics.ts';

// Asking the team's app for what the team shares: rulebooks (src/rules/team.ts) and bunker logos (teamLogos.ts).

/** status 0: no signal, or the team's app is having trouble. */
export type Answer<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Calls for one kind of thing, such as "rulebooks". `path` is '' for the list, or a slash and an id. */
export const teamCall =
  (kind: string) =>
  async <T>(path: string, read: (b: Record<string, unknown>) => T | null, init: RequestInit = {}): Promise<Answer<T>> => {
    const away = { ok: false, status: 0, error: '' } as const;
    try {
      const res = await fetch(`${LOGISTICS}api/${kind}${path}`, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(path ? 60_000 : 15_000), ...init });
      const body: unknown = await res.json().catch(() => null);
      if (res.ok) {
        const value = isObj(body) ? read(body) : null;
        return value ? { ok: true, value } : away; // an answer that isn't a list (a Wi-Fi sign-in page) counts as no signal
      }
      if (res.status >= 500 || res.status === 429) return away;
      return { ok: false, status: res.status, error: isObj(body) ? text(body.error, 200) : '' };
    } catch {
      return away;
    }
  };

export const whyNot = ({ status, error }: { status: number; error: string }) =>
  status === 401 ? 'Sign in on Team first, then try again.' : status ? error || 'The team’s app said no.' : 'Couldn’t reach the team’s app. Try again with signal.';

/** One job at a time, so a list asked for before something is sent or removed is never used after it. */
export function takeTurns() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(job: () => Promise<T>): Promise<T> => {
    const run = last.then(job, job);
    last = run.catch(() => {});
    return run;
  };
}
