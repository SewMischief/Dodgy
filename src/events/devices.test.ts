// One event sent as a file between two and three devices, each with its own storage, through the real share and import.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../scripts/test-device.mjs';
import type { Tournament } from '../track/types.ts';

const { clear, entries, setMany } = await import('idb-keyval');
const { importAny, exportTournament } = await import('../track/io.ts');
const { loadTournaments, saveTournament } = await import('../track/store.ts');
const { blankEvent, loadAllEvents, saveEvent } = await import('./store.ts');

let sent = '';
Object.defineProperty(globalThis, 'navigator', { value: { canShare: () => true, share: async ({ files }: { files: File[] }) => void (sent = await files[0].text()) }, configurable: true });
const NAME = 'Test Open 2027';
const game = (day: string, b: string) => ({ round: 'Prelims', a: 'u', b, day, time: '9:00 AM', sa: 0, sb: 0, upcoming: true });
const first = (): Tournament => ({
  id: 't', name: NAME, event: NAME, division: 'Pro X-Ball', createdAt: 1, updatedAt: 1, scheduleAt: 1, games: [game('Fri', 'h'), game('Sat', 'd')],
  teams: [{ id: 'u', name: 'Uprising', ours: true, players: [{ id: 'p', name: 'Al Test', number: '7' }, { id: 'q', name: 'Bo Test', number: '8' }] }, { id: 'h', name: 'Heat', players: [] }, { id: 'd', name: 'Dynasty', players: [] }],
});
const tour = async () => (await loadTournaments(true)).find((x) => x.id === 't')!;
const event = async () => (await loadAllEvents()).find((x) => x.tournamentId === 't')!;

class Device {
  saved: [IDBValidKey, unknown][] = [];
  id: string;
  constructor(id: string) {
    this.id = id;
  }
  async on<T>(f: () => Promise<T>): Promise<T> {
    await clear();
    localStorage.clear();
    if (this.saved.length) await setMany(structuredClone(this.saved));
    localStorage.setItem('device-id', this.id);
    const out = await f();
    this.saved = structuredClone(await entries());
    return out;
  }
  change = (f: (t: Tournament) => void) => this.on(async () => {
    const t = structuredClone(await tour());
    f(t);
    await saveTournament(t);
  });
  place = (place?: string) => this.on(async () => saveEvent({ ...(await event()), place }));
  /** Sends the event to another device. Returns what that one says. */
  async to(other: Device) {
    await new Promise((r) => setTimeout(r, 2));
    const file = await this.on(async () => (await exportTournament(await tour()), sent));
    return (await other.on(() => importAny(file))).replaceAll(NAME, 'T');
  }
  show = () => this.on(async () => {
    const t = await tour();
    return `${(await event()).place} ${t.teams[0].players.map((p) => p.number)} ${t.games!.map((g) => g.day + g.b)}`;
  });
}
/** A made the event, and the rest have it from A. */
async function start() {
  const [a, b, c] = ['A', 'B', 'C'].map((id) => new Device(id));
  await a.on(async () => {
    await saveTournament(first());
    await saveEvent({ ...blankEvent(), id: 'e', name: NAME, place: 'P1', start: '2027-06-01', end: '2027-06-04', tournamentId: 't' });
  });
  await a.to(b);
  await a.to(c);
  return [a, b, c];
}

test('a game, a player, or a place taken off here doesn’t come back from another device', async () => {
  const [a, b] = await start();
  await a.change((t) => (t.games!.pop(), t.teams[0].players.pop()));
  assert.equal(await a.to(b), 'Nothing new for T. Different in the file, so yours stayed: 1 game they took off');
  assert.equal(await b.to(a), 'Nothing new for T');
  assert.equal(await a.show(), 'P1 7 Frih');
  // Cleared on the device that got it.
  await b.place(undefined);
  await a.to(b);
  assert.equal(await b.show(), 'undefined 7,8 Frih,Satd');
});

test('a game given another opponent is there once on the device that changed it', async () => {
  const [a, b] = await start();
  await a.change((t) => (t.games![1].b = 'h'));
  await a.to(b);
  await b.to(a);
  assert.equal(await a.show(), 'P1 7,8 Frih,Sath');
});

test('three devices: a change made on one goes over, and an old copy never undoes it', async () => {
  const change = async (d: Device) => (await d.place('P2'), d.change((t) => (t.teams[0].players[0].number = '70')));
  const [, b, c] = await start();
  await change(b);
  assert.equal(await c.to(b), 'Nothing new for T');
  assert.equal(await b.show(), 'P2 70,8 Frih,Satd');
  assert.equal(await b.to(c), 'New for T: the place and teams and players');
  assert.equal(await c.show(), 'P2 70,8 Frih,Satd');

  // The change comes from the first device, and only one of the others has its newer file.
  const [a2, b2, c2] = await start();
  await change(a2);
  await a2.to(b2);
  assert.equal(await c2.to(b2), 'Nothing new for T');
  assert.equal(await b2.to(c2), 'New for T: the place and teams and players');
  assert.deepEqual([await b2.show(), await c2.show()], ['P2 70,8 Frih,Satd', 'P2 70,8 Frih,Satd']);
});
