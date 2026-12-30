// A pretend device for `npm test`: real IndexedDB behavior in memory, and settings (localStorage). Import it first,
// then load the app's own files with `await import(...)`, since they import each other the way Vite reads them.
import 'fake-indexeddb/auto';
import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
  if (s === 'virtual:pwa-register') return { url: 'data:text/javascript,export const registerSW = (o) => globalThis.pwa(o)', shortCircuit: true };
  if (s.endsWith('/track/listen')) return { url: 'data:text/javascript,export const voiceOnPhone = async () => globalThis.voice.here, hear = (...a) => globalThis.voice.hear(...a)', shortCircuit: true };
  try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; }
}
export async function load(u, c, next) { return next(u, u.endsWith('.json') ? { ...c, importAttributes: { type: 'json' } } : c); }`),
);

/** The offline copy (src/lib/update.ts): `arrive()` is a new version finishing its download, `restarts` counts how often one went in. */
export const newVersion = { arrive: () => {}, restarts: 0 };
globalThis.pwa = (o) => {
  newVersion.arrive = o.onNeedRefresh;
  return async () => void newVersion.restarts++;
};

/** The offline voice (src/track/listen): whether it's on this device, and what it hears in a recording. */
export const voice = (globalThis.voice = { here: true, hear: async () => ({ text: '' }) });

const saved = new Map();
/** Set to a number to refuse any setting longer than that, as a full device does. */
export const settingsLimit = { chars: Infinity };
globalThis.localStorage = {
  get length() { return saved.size; },
  key: (i) => [...saved.keys()][i] ?? null,
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => {
    if (String(v).length > settingsLimit.chars) throw new DOMException('Full', 'QuotaExceededError');
    saved.set(k, String(v));
  },
  removeItem: (k) => void saved.delete(k),
  clear: () => saved.clear(),
};

const realPut = IDBObjectStore.prototype.put;
/** The device runs out of room: the next `n` writes land, then `times` fail (every one, until `roomAgain()`, if left out). */
export function fullAfter(n, times = Infinity) {
  IDBObjectStore.prototype.put = function (...a) {
    if (n-- > 0 || times-- <= 0) return realPut.apply(this, a);
    this.transaction.abort();
    throw new DOMException('Full', 'QuotaExceededError');
  };
}
export const roomAgain = () => void (IDBObjectStore.prototype.put = realPut);
