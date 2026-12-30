// When the saved settings or bunkers can't be read as the app opens, it runs on the built-in ones. Saving a change then
// would put those over the person's own, so nothing is saved until the app is opened again, and it says so.
export const unreadWords = (app: string) => `${app} couldn’t read your saved settings. They’re safe, but changes to them won’t be saved until you close ${app} and open it again.`;

let unread = false;
let told = false;
export const couldNotRead = () => void (unread = true);

/** Whether a changed setting or bunker may be saved. The first one that can't be says why. */
export function maySave(app: string, say: (text: string) => void): boolean {
  if (unread && !told) {
    told = true;
    say(unreadWords(app));
  }
  return !unread;
}
