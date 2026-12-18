// The public field program's saved data (Goldy, Dec 17): its own database, never Dodgy's.
// Both programs live under sewmischief.github.io, and a browser shares storage within one address, so the field
// build points every `import ... from 'idb-keyval'` here (vite.config.ts, mode "field"). The same calls then
// read and write "dodgy-field" instead of Dodgy's default store, so the field program can't see or touch
// Dodgy's rosters, scouting, or plans on a shared iPad.
import * as real from '../../node_modules/idb-keyval/dist/index.js';

const store = real.createStore('dodgy-field', 'keyval');

export const get: typeof real.get = (k) => real.get(k, store);
export const set: typeof real.set = (k, v) => real.set(k, v, store);
export const del: typeof real.del = (k) => real.del(k, store);
export const getMany: typeof real.getMany = (ks) => real.getMany(ks, store);
export const setMany: typeof real.setMany = (es) => real.setMany(es, store);
export const delMany: typeof real.delMany = (ks) => real.delMany(ks, store);
export const entries: typeof real.entries = () => real.entries(store);
export const keys: typeof real.keys = () => real.keys(store);
export const values: typeof real.values = () => real.values(store);
export const update: typeof real.update = (k, fn) => real.update(k, fn, store);
export const clear: typeof real.clear = () => real.clear(store);
export const createStore = real.createStore;
export const promisifyRequest = real.promisifyRequest;
