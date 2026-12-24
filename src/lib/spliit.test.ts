import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupLink, savedGroup, saveGroup } from './spliit.ts';
import { localPart } from './backup.ts';

const ID = 'aB3_x-9sampleGroup';
const LINK = `https://spliit.app/groups/${ID}`;

function memory() {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}

test('a group link is found however it was copied, and always opens the group itself', () => {
  for (const s of [LINK, ` ${LINK}/ `, `${LINK}/expenses?ref=share`, `${LINK}/balances#top`, `spliit.app/groups/${ID}`, `Join our group: ${LINK}/expenses.`, LINK.replace('https', 'http')])
    assert.equal(groupLink(s), LINK, s);
});

test('anything that is not a Spliit group is refused', () => {
  for (const s of ['', 'hello', 'https://spliit.app', 'https://spliit.app/groups', 'https://spliit.app/groups/create', `https://notspliit.app/groups/${ID}`, `https://spliit.app.evil.com/groups/${ID}`, `https://evil.com/?u=spliit.app/groups/${ID}`, `https://evil.com/spliit.app/groups/${ID}`, `https://spliit.app@evil.com/groups/${ID}`, 'javascript:alert(1)'])
    assert.equal(groupLink(s), null, s);
});

test('the link is remembered on this device, and a broken saved one is ignored', () => {
  const store = memory();
  assert.equal(savedGroup(store), null);
  saveGroup(LINK, store);
  assert.equal(savedGroup(store), LINK);
  store.setItem('dodgy:spliit', 'javascript:alert(1)');
  assert.equal(savedGroup(store), null);
});

// Anyone with the link can get into the group, so it never leaves the device in a backup file.
test('the link stays out of backups', () => {
  const store = memory();
  saveGroup(LINK, store);
  store.setItem('dodgy:look', 'lodge');
  assert.deepEqual(localPart(store), { 'dodgy:look': 'lodge' });
});

test("Expenses and Logistics are in Dodgy's menu under App settings, and not in Field Day's", () => {
  const src = readFileSync(new URL('../components/DodgyMenu.tsx', import.meta.url), 'utf8');
  const cut = src.indexOf('export function FieldDayShared');
  assert.match(src.slice(src.indexOf('export function DodgyShared'), cut), /dm-more[\s\S]*<ExpensesRow[\s\S]*<LogisticsRow/);
  assert.doesNotMatch(src.slice(cut), /<ExpensesRow|<LogisticsRow/);
});
