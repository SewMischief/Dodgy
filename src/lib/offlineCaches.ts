// Names of the caches that hold Dodgy's big downloads (voice listening, the physics deck). They are apart from the app's
// own offline copy, so an app update or Refresh site never fetches them again. vite.config.ts uses the deck names too.
export const VOICE_CACHE = 'dodgy-voice-v1';
export const DECK_CACHE = 'physics-deck';
export const DECK_DATA_CACHE = 'physics-deck-data';

/**
 * Is this cache the offline copy of the app at `scope`? Dodgy and Field Day can share one address, and each app's copy
 * carries its own folder in its name.
 */
export const isAppCopy = (cache: string, scope: string) => cache.includes('-precache-') && cache.endsWith(scope);
