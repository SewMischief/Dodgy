/**
 * The field program's small settings (last field, menu spots) get their own names in the browser's local
 * storage, so they never mix with Dodgy's, which sits at the same address. Runs before anything else loads.
 */
export const PREFIX = 'dodgy-field:';

export function separateLocalStorage(proto: Storage = Storage.prototype) {
  const get = proto.getItem;
  const put = proto.setItem;
  const drop = proto.removeItem;
  const key = proto.key;
  proto.getItem = function (k: string) {
    return get.call(this, PREFIX + k);
  };
  proto.setItem = function (k: string, v: string) {
    put.call(this, PREFIX + k, v);
  };
  proto.removeItem = function (k: string) {
    drop.call(this, PREFIX + k);
  };
  // Going through the names one by one (the backup does) sees the field program's own, and nothing of Dodgy's.
  proto.key = function (i: number) {
    const k = key.call(this, i);
    return k?.startsWith(PREFIX) ? k.slice(PREFIX.length) : null;
  };
  // Clearing only clears the field program's own names, never Dodgy's.
  proto.clear = function () {
    const mine: string[] = [];
    for (let i = 0; i < this.length; i++) {
      const k = key.call(this, i);
      if (k?.startsWith(PREFIX)) mine.push(k);
    }
    mine.forEach((k) => drop.call(this, k));
  };
}
