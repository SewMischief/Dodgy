// A short note over whatever is on screen, for something that ends after its own page is gone. App.tsx shows it.
const SAY = 'dodgy:say';
export const say = (text: string) => void window.dispatchEvent(new CustomEvent(SAY, { detail: text }));
export function onSay(show: (text: string) => void): () => void {
  const f = (e: Event) => show((e as CustomEvent<string>).detail);
  window.addEventListener(SAY, f);
  return () => window.removeEventListener(SAY, f);
}
