// The team's shared expenses live in Spliit (spliit.app), a free site for splitting costs. Dodgy only remembers the
// group's link and opens it: Spliit doesn't let other sites show it inside their pages.
// Anyone with the link can get into the group, so it is kept on this device only: never in the code or in a backup.

export const SPLIIT_KEY = 'dodgy:spliit';

/** The group's own address from whatever was pasted (a bare link, one with extras, or a message around it), or null. */
export function groupLink(pasted: string): string | null {
  const id = /(?:^|\s)(?:https?:\/\/)?spliit\.app\/groups\/([\w-]+)/i.exec(pasted)?.[1];
  return id && id !== 'create' ? `https://spliit.app/groups/${id}` : null;
}

export function savedGroup(store: Pick<Storage, 'getItem'> = localStorage): string | null {
  return groupLink(store.getItem(SPLIIT_KEY) ?? '');
}

export function saveGroup(link: string, store: Pick<Storage, 'setItem'> = localStorage): void {
  store.setItem(SPLIIT_KEY, link);
}
