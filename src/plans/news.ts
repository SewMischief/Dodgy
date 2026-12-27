import { tooNew } from './format.ts';
import { newer, type State } from './sync.ts';

/**
 * Why the Dodgy is red (Goldy, Dec 26: "instead of adding buttons, just turn the dodgy red"), in the words of the menu's
 * first row. Nothing when there's nothing to do: an old check with no signal is no reason, and Team plans says that itself.
 */
export function planNews(s: State): { title: string; detail: string; get: boolean } | null {
  const fresh = s.reach === 'not-allowed' ? [] : newer(s);
  const ready = fresh.filter((p) => !tooNew(p.needs));
  const names = (list: typeof fresh) => (list.length > 2 ? `${list.length} newer plans` : list.map((p) => (p.game ? 'Game plan' : p.name)).join(' and '));
  if (ready.length) return { title: 'Update plans', detail: names(ready), get: true };
  if (s.told.length || s.waiting.some((i) => i.refused && i.by === s.list?.me)) return { title: 'Check team plans', detail: 'There’s a message for you', get: false };
  if (fresh.length) return { title: 'See new plans', detail: 'They need a newer Dodgy', get: false };
  return null;
}
