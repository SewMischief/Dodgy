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

// Goldy (Dec 23): a Team page on Home, "But I don't want to clutter the screen".
test('Messages, Logistics, and Expenses are on the Team page, and out of the Dodgy menu and Field Day', () => {
  const read = (f: string) => readFileSync(new URL(`../components/${f}`, import.meta.url), 'utf8');
  assert.match(read('TeamScreen.tsx'), /<MessagesRow \/>[\s\S]*<LogisticsRow \/>[\s\S]*<ExpensesRow \/>/);
  assert.doesNotMatch(read('DodgyMenu.tsx'), /ExpensesRow|LogisticsRow/);
  assert.match(read('StartScreen.tsx'), /mode\('team', 'Team', p\.onTeam\)/);
});
