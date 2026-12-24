import test from 'node:test';
import assert from 'node:assert/strict';
import { lines, loadLines, openedTeamApp, tickerState } from './ticker.ts';

const device = () => {
  const saved = new Map<string, string>();
  return { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k), saved };
};
const message = (id: string, text: string, files: Array<{ picture: boolean }> = []) => ({ id, name: 'Sam', text, files });
const answer = async (status: number, body: unknown, store: ReturnType<typeof device>) => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => Response.json(body, { status });
  try {
    return await loadLines('https://example.com/', store);
  } finally {
    globalThis.fetch = real;
  }
};

test('each message is one line, and a picture without words is named', () => {
  const got = lines([message('1', 'Van leaves\n\nat 7 '), message('2', '', [{ picture: true }]), message('3', '', [{ picture: false }]), message('4', '😀'.repeat(200))]);
  assert.deepEqual(got.slice(0, 3).map((l) => l.text), ['Van leaves at 7', 'sent a picture', 'sent a file']);
  assert.equal(got[3].text, '😀'.repeat(140) + '…');
  assert.equal(lines(Array.from({ length: 50 }, (_, i) => message(String(i), 'x'))).length, 10);
});

test('Home asks only after the team app was opened here, and stops once signed out', async () => {
  const d = device();
  assert.equal(tickerState(d), null);
  openedTeamApp(d);
  assert.equal(tickerState(d), 'ask');
  assert.equal((await answer(200, { messages: [message('1', 'hi')] }, d))?.length, 1);
  assert.equal(tickerState(d), 'on');
  openedTeamApp(d);
  assert.equal(tickerState(d), 'on');
  assert.equal(await answer(503, {}, d), undefined);
  assert.equal(tickerState(d), 'on', 'no answer changes nothing');
  assert.equal(await answer(200, { messages: [], note: 'x' }, d), null);
  assert.equal(tickerState(d), 'ask');
  assert.equal(await answer(401, {}, d), null);
  assert.equal(tickerState(d), null);
});

test('no message is saved on the device', async () => {
  const d = device();
  await answer(200, { messages: [message('1', 'secret plan')] }, d);
  assert.deepEqual([...d.saved.values()], ['on']);
});
