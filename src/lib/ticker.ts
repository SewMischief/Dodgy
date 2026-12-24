// The message ticker across the bottom of Home. Only what this device needs to know before asking the team's app:
// nothing (never opened here, so Home never asks), 'ask' (it was opened here), or 'on' (there were messages last time,
// so Home keeps room for them from the start and nothing jumps). The messages themselves are never saved.
// The key has no "dodgy:" in front, so it stays out of backups: it is about this device's sign-in.

const KEY = 'team-ticker';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const tickerState = (store: Store = localStorage) => store.getItem(KEY);

export function openedTeamApp(store: Store = localStorage): void {
  if (!store.getItem(KEY)) store.setItem(KEY, 'ask');
}

export interface Line {
  id: string;
  name: string;
  text: string;
}

/** The newest messages as single lines. Pictures and files without words are named instead. */
export function lines(messages: Array<Line & { files: Array<{ picture: boolean }> }>): Line[] {
  return messages.slice(0, 10).map(({ id, name, text, files }) => {
    const words = Array.from(text.replace(/\s+/g, ' ').trim());
    const sent = files.some((f) => f.picture) ? 'sent a picture' : 'sent a file';
    return { id, name, text: words.length > 140 ? words.slice(0, 140).join('') + '…' : words.join('') || sent };
  });
}

/** Asks for the newest messages, as whoever is signed in on this device. Null means show nothing; undefined, no answer. */
export async function loadLines(url: string, store: Store = localStorage): Promise<Line[] | null | undefined> {
  try {
    const res = await fetch(url, { credentials: 'include' });
    if (res.status === 401 || res.status === 403) {
      store.removeItem(KEY); // signed out, or not on the team: don't ask again until the team's app is opened here
      return null;
    }
    if (!res.ok) return undefined;
    const got = lines((await res.json()).messages);
    store.setItem(KEY, got.length ? 'on' : 'ask');
    return got.length ? got : null;
  } catch {
    return undefined;
  }
}
