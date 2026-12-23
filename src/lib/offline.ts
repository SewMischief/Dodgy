// Save everything for offline (Goldy, Dec 23): the app itself is always stored, but its two big downloads, voice
// listening and the physics deck, are fetched when first used. This gets both at once, before a trip.
import { deckFiles, type Deck } from '../library/deckFiles.ts';
import { DECK_CACHE, DECK_DATA_CACHE } from './offlineCaches.ts';

/** Rough download sizes, for the button and the progress bar. */
const DECK_MB = 24;
export const OFFLINE_MB = 93 + DECK_MB;

const url = (path: string) => new URL(path, document.baseURI).href;
const LIST = 'deck/deck.json';

/** The deck files this device doesn't have yet. */
async function deckMissing(d: Deck): Promise<string[]> {
  const cache = await caches.open(DECK_CACHE);
  const have = new Set((await cache.keys()).map((r) => r.url));
  return deckFiles(d).map(url).filter((u) => !have.has(u));
}

/** Is everything on this device? */
export async function allSaved(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const list = await (await caches.open(DECK_DATA_CACHE)).match(url(LIST));
  if (!list || (await deckMissing(await list.json())).length) return false;
  return (await import('../track/listen')).voiceOnPhone();
}

async function saveDeck(onPart: (part: number) => void) {
  const res = await fetch(url(LIST), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} for the deck`);
  const deck: Deck = await res.clone().json();
  const cache = await caches.open(DECK_CACHE);
  const missing = await deckMissing(deck);
  let done = 0;
  const next = async () => {
    for (let u = missing.pop(); u; u = missing.pop()) {
      await cache.add(u);
      onPart(++done / (done + missing.length));
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  // An older deck's files are no use any more.
  const keep = new Set(deckFiles(deck).map(url));
  await Promise.all((await cache.keys()).filter((r) => !keep.has(r.url)).map((r) => cache.delete(r)));
  await (await caches.open(DECK_DATA_CACHE)).put(url(LIST), res);
}

/** Downloads whatever is missing. What did arrive stays, so a second try carries on from there. */
export async function saveAll(onProgress: (percent: number) => void) {
  void navigator.storage?.persist?.();
  const { saveVoice } = await import('../track/listen');
  let voice = 0;
  let deck = 0;
  const tell = () => onProgress(Math.min(99, Math.floor(((voice * (OFFLINE_MB - DECK_MB) + deck * DECK_MB) / OFFLINE_MB) * 100)));
  await saveDeck((p) => ((deck = p), tell()));
  deck = 1;
  await saveVoice((got, total) => ((voice = got / total), tell()));
}
