import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stayOn } from './awake.ts';

/** A page, and a phone that keeps its screen on when asked. Like an iPhone, it lets go by itself when the page is hidden. */
function phone() {
  const page = Object.assign(new EventTarget(), { hidden: false }), p = { page, asked: 0, on: false };
  const screen = {
    async request() {
      if (page.hidden) throw new Error('hidden');
      p.asked++;
      p.on = true;
      const held = { released: false, async release() { held.released = true; p.on = false; } };
      page.addEventListener('visibilitychange', () => page.hidden && void held.release());
      return held;
    },
  };
  return Object.assign(p, { screen });
}
const soon = () => new Promise((r) => setImmediate(r));

test('the screen stays on while someone touches it now and then, and goes off by itself when nobody has for a long time', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = phone();
  stayOn(p.page, p.screen, 1000);
  await soon();
  for (let i = 0; i < 5; i++) {
    t.mock.timers.tick(900);
    p.page.dispatchEvent(new Event('touchend'));
    await soon();
  }
  assert.deepEqual([p.on, p.asked], [true, 1]);
  t.mock.timers.tick(1000);
  await soon();
  assert.equal(p.on, false);
  p.page.dispatchEvent(new Event('touchend'));
  await soon();
  assert.deepEqual([p.on, p.asked], [true, 2]);
});

test('it’s asked for again when the page is back on the screen', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = phone();
  stayOn(p.page, p.screen, 60_000);
  await soon();
  for (const hidden of [true, false]) {
    p.page.hidden = hidden;
    p.page.dispatchEvent(new Event('visibilitychange'));
    await soon();
  }
  assert.deepEqual([p.on, p.asked], [true, 2]);
});

test('a phone that can’t, or says no, does no harm', async () => {
  stayOn(phone().page, undefined, 1);
  stayOn(phone().page, { request: async () => { throw new Error('no'); } }, 1);
  await soon();
});
