import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayOf, holdDays, KEY, sendDays, used, withUse, type Day, type Days } from './usage.ts';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const noon = new Date(2026, 11, 26, 12);

test('a section counts once a day, and a new one or a new version goes out again', () => {
  const one = withUse({}, 'Home', noon, 'v3.75');
  assert.deepEqual(one, { '2026-12-26': { version: 'v3.75', sections: ['Home'] } });
  const sent: Days = { '2026-12-26': { ...one['2026-12-26'], sent: true } };
  assert.deepEqual(withUse(sent, 'Home', noon, 'v3.75'), sent);
  assert.deepEqual(withUse(sent, 'Plan', noon, 'v3.75')['2026-12-26'], { version: 'v3.75', sections: ['Home', 'Plan'] });
  assert.equal(withUse(sent, 'Home', noon, 'v3.76')['2026-12-26'].sent, undefined);
});

test('days older than 14 are dropped, and the day is the one on this device', () => {
  const day: Day = { version: 'v3.75', sections: ['Walk'] };
  assert.deepEqual(Object.keys(withUse({ '2026-12-11': day, '2026-12-12': day }, 'Home', noon)), ['2026-12-12', '2026-12-26']);
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('each unsent day goes out with only the day, name, version, and sections', async () => {
  const days: Days = { '2026-12-24': { version: 'v3.75', sections: ['Home'], sent: true }, '2026-12-25': { version: 'v3.75', sections: ['Plan'] }, '2026-12-26': { version: 'v3.75', sections: ['Scout'] } };
  const run = async (status: number) => {
    const asked: Array<{ url: string; body: unknown }> = [], sent: string[] = [];
    const ask = (async (url: string, init: RequestInit) => {
      asked.push({ url, body: JSON.parse(init.body as string) });
      return new Response('{}', { status });
    }) as unknown as typeof fetch;
    await sendDays(days, 'Sam', (d) => sent.push(d), ask);
    return { asked, sent };
  };
  const ok = await run(200);
  assert.deepEqual(ok.asked[0], { url: 'https://logistics.sewmischief.com/api/usage', body: { day: '2026-12-25', name: 'Sam', version: 'v3.75', sections: ['Plan'] } });
  assert.deepEqual(ok.sent, ['2026-12-25', '2026-12-26']);
  assert.deepEqual((await run(400)).sent, ['2026-12-25', '2026-12-26'], 'refused for good: not tried forever');
  const full = await run(429);
  assert.deepEqual([full.sent, full.asked.length], [[], 2], 'a full day waits without holding up the next');
  const busy = await run(503);
  assert.deepEqual([busy.sent, busy.asked.length], [[], 1], 'a busy server: everything waits');
});

test('it stays out of backups and Field Day, and App settings says what is counted', () => {
  assert.ok(!KEY.startsWith('dodgy:'));
  for (const f of ['../sandbox/SandboxScreen.tsx', '../play/PlayGame.tsx']) assert.match(read(f), /if \(!SOLO\) used\(/);
  assert.match(read('../components/DodgyMenu.tsx'), /\{!SOLO && <p className="dm-told">Goldy can see/);
});

test('as a new version goes in, leaving Dodgy saves the day but sends nothing', async () => {
  const page = new EventTarget() as EventTarget & { visibilityState: string };
  page.visibilityState = 'visible';
  const asked: string[] = [];
  const device = new Map<string, string>([['dodgy:guest', JSON.stringify({ key: 'name', name: 'Sam' })]]);
  Object.assign(globalThis, {
    document: page,
    window: Object.assign(new EventTarget(), { setTimeout, clearTimeout }),
    localStorage: { getItem: (k: string) => device.get(k) ?? null, setItem: (k: string, v: string) => void device.set(k, v) },
    fetch: async (url: string) => (asked.push(url), new Response('{}')),
  });
  const leave = async () => {
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 50));
  };
  used('Home');
  await leave();
  assert.equal(asked.length, 1, 'on any other day it goes out');
  holdDays();
  used('Plan');
  await leave();
  assert.equal(asked.length, 1);
  const [day] = Object.values(JSON.parse(device.get(KEY)!) as Days);
  assert.deepEqual([day.sections, day.sent], [['Home', 'Plan'], undefined]);
});
