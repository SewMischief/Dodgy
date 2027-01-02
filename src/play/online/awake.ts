// The screen of a phone that's playing. Pure: the page and the screen are given to it, so it can be tested without a phone.

type Held = { released: boolean; release(): Promise<unknown> };
/** The screen stays on, as far as the phone allows, until nobody has touched it for this many ms. Some phones only allow it after a touch. */
export function stayOn(page: EventTarget & { hidden: boolean }, screen: { request(what: 'screen'): Promise<Held> } | undefined, ms: number) {
  let held: Held | undefined, off: ReturnType<typeof setTimeout> | undefined;
  const on = async () => {
    clearTimeout(off);
    off = setTimeout(() => void held?.release(), ms);
    if (page.hidden || (held && !held.released)) return;
    held = await screen?.request('screen').catch(() => undefined);
  };
  for (const t of ['touchend', 'click', 'visibilitychange']) page.addEventListener(t, () => void on());
  void on();
}
