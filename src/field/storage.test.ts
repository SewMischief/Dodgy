import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PREFIX, separateLocalStorage } from './storage.ts';

/** A stand-in for the browser's local storage, shared by Dodgy and the field program at one address. */
class FakeStorage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

test('the field program keeps its own names in local storage and never touches Dodgy’s', () => {
  const s = new FakeStorage();
  s.setItem('dodgy:sandbox:last', 'dodgy’s last field');
  separateLocalStorage(FakeStorage.prototype as unknown as Storage);
  // The field program can't see Dodgy's value under the same name...
  assert.equal(s.getItem('dodgy:sandbox:last'), null);
  // ...and its own goes under its own name.
  s.setItem('dodgy:sandbox:last', 'field’s last field');
  assert.equal(s.getItem('dodgy:sandbox:last'), 'field’s last field');
  assert.equal(s.m.get('dodgy:sandbox:last'), 'dodgy’s last field');
  assert.equal(s.m.get(PREFIX + 'dodgy:sandbox:last'), 'field’s last field');
  // Going through the names one by one (the backup) shows only its own, by the names it gave them.
  assert.deepEqual([s.key(0), s.key(1)], [null, 'dodgy:sandbox:last']);
  // Clearing clears only the field program's names.
  s.clear();
  assert.deepEqual([...s.m.keys()], ['dodgy:sandbox:last']);
});
