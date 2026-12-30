import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plansApi } from './api.ts';
import { canChange, cleanInfo, hashOf, NEEDS, tooNew } from './format.ts';
import { usesTeam, setUsesPlans } from './gate.ts';
import { standIn, type Person } from './standIn.ts';
import { planNews } from './news.ts';
import { makePlans, newer, type Fields, type Kv } from './sync.ts';
import { teamCopyId } from '../lib/teamCopy.ts';

const kv = (): Kv & { m: Map<string, unknown> } => {
  const m = new Map<string, unknown>();
  return {
    m,
    get: async <T>(k: string) => structuredClone(m.get(k)) as T | undefined,
    set: async (k, v) => void m.set(k, structuredClone(v)),
    del: async (k) => void m.delete(k),
    all: async <T>(p: string) => [...m].filter(([k]) => k.startsWith(p)).map(([, v]) => structuredClone(v) as T),
  };
};

/** One device, signed in as someone, with layouts that are just { bunkers, lines, zones }. */
type Content = { bunkers: string; lines: string[]; zones?: string[] };
let n = 0;
function device(server: ReturnType<typeof standIn>, who: Person | null) {
  const layouts = new Map<string, { name: string; content: Content; personal?: string }>();
  const d = { who, signal: true, /** Lose the answer to the next save, after it lands. */ loseAnswer: false, /** Something that happens just before a save gets there. */ beforeSave: undefined as (() => void) | undefined, sent: 0, layouts };
  const ask = (async (url: string, init: RequestInit = {}) => {
    if (!d.signal) throw new TypeError('Load failed');
    if (init.method === 'PUT') d.beforeSave?.();
    if (init.method === 'PUT') d.sent++;
    const a = server.answer(d.who, init.method ?? 'GET', url, init.body as string);
    if (d.loseAnswer && init.method === 'PUT') {
      d.loseAnswer = false;
      d.signal = false;
      throw new TypeError('Load failed');
    }
    return new Response(JSON.stringify(a.body), { status: a.status });
  }) as unknown as typeof fetch;
  const fields: Fields = {
    read: async (id) => {
      const l = structuredClone(layouts.get(id));
      return l && { name: l.name, fingerprint: l.content.bunkers, content: l.content };
    },
    write: async (id, name, content, notesOf) => void layouts.set(id, structuredClone({ name, content: content as Content, personal: layouts.get(notesOf ?? id)?.personal })),
    personal: async (id) => !!layouts.get(id)?.personal,
    remove: async (id) => void layouts.delete(id),
    newId: () => `new${++n}`,
    open: (data) => {
      if (!data || !Array.isArray((data as Content).lines)) throw new Error('It isn’t a Dodgy plan.');
      return data;
    },
    pack: (c) => c,
    has: (c, what) => (what === 'zones' ? !!(c as Content).zones?.length : what === 'lanes' ? (c as Content).lines.length > 0 : (c as Content).lines.includes(what.slice(6))),
    gameSkips: (c, out, fromOwn) => {
      const { lines, zones } = c as Content;
      const all = lines.every((l) => out.includes(`lanes:${l}`)) && (fromOwn || lines.length);
      return [...new Set([...out, ...(all ? (['lanes'] as const) : []), ...(fromOwn && !zones?.length ? (['zones'] as const) : [])])];
    },
    without: (c, out, keep) => ({ ...(c as Content), ...(out.includes('zones') && { zones: (keep as Content | undefined)?.zones ?? [] }), lines: out.includes('lanes') ? (keep as Content | undefined)?.lines ?? [] : (c as Content).lines.filter((l) => !out.includes(`lanes:${l}`) || (keep as Content | undefined)?.lines.includes(l)) }),
  };
  const own = kv();
  const beside = kv();
  const plans = makePlans({ api: plansApi(ask, 'https://team.test/'), beside, own, fields });
  return Object.assign(d, {
    plans,
    draw: (id: string, line: string) => layouts.get(id)!.content.lines.push(line),
    add: (id: string, name = 'World Cup', bunkers = 'wc') => layouts.set(id, { name, content: { bunkers, lines: [] } }),
    lines: (id: string) => layouts.get(id)?.content.lines,
    /** The app closed and opened again. */
    reopen: () => makePlans({ api: plansApi(ask, 'https://team.test/'), beside, own, fields }),
  });
}
const coach: Person = { id: 'u1', name: 'Coach', level: 'game' };
const coach2: Person = { id: 'u2', name: 'Assistant', level: 'game' };
const player: Person = { id: 'u3', name: 'Player', level: 'send' };
const viewer: Person = { id: 'u4', name: 'Viewer', level: 'view' };

test('a sent plan reaches a teammate whole, as its own copy, and a newer one replaces it', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, viewer);
  a.add('wc');
  a.draw('wc', 'lane 1');
  b.add('mine', 'My World Cup');
  b.draw('mine', 'my line');
  await a.plans.send('wc', 'own', 'Break one');
  await b.plans.check();
  const [p] = newer(await b.plans.state());
  assert.equal(p.name, 'Break one');
  assert.equal(await b.plans.update(), 1);
  assert.deepEqual(b.lines(teamCopyId(p.id)), ['lane 1']);
  assert.deepEqual(b.lines('mine'), ['my line'], 'your own layout is never touched');

  a.draw('wc', 'lane 2');
  await a.plans.send('wc', 'own', 'Break one');
  assert.equal(s.plans.size, 1, 'sending again changes the same plan');
  await b.plans.check();
  assert.equal(newer(await b.plans.state()).length, 1);
  assert.deepEqual(b.lines(teamCopyId(p.id)), ['lane 1'], 'looking changes nothing');
  await b.plans.update();
  assert.deepEqual(b.lines(teamCopyId(p.id)), ['lane 1', 'lane 2']);
  assert.equal(newer(await b.plans.state()).length, 0);
  assert.equal(newer(await a.plans.state()).length, 0, 'your own save is never news to you');
});

test('a plan sent with no signal waits, survives closing Dodgy, and goes once', async () => {
  const s = standIn();
  const a = device(s, player);
  a.add('wc');
  await a.plans.check();
  a.signal = false;
  a.draw('wc', 'lane 1');
  await a.plans.send('wc', 'own', 'Mine');
  a.draw('wc', 'lane 2');
  await a.plans.send('wc', 'own', 'Mine');
  assert.equal((await a.plans.state()).waiting.length, 1, 'the newer one takes the older one’s place');
  a.signal = true;
  const again = a.reopen();
  await again.sendWaiting();
  assert.equal(s.plans.size, 1);
  assert.deepEqual(([...s.plans.values()][0].data as Content).lines, ['lane 1', 'lane 2']);
  assert.equal((await again.state()).waiting.length, 0);
});

test('a save whose answer was lost is not sent as a second plan, and the next one builds on it', async () => {
  const s = standIn();
  const a = device(s, player);
  a.add('wc');
  await a.plans.check();
  a.loseAnswer = true;
  a.draw('wc', 'lane 1');
  await a.plans.send('wc', 'own', 'Mine');
  a.draw('wc', 'lane 2');
  await a.plans.send('wc', 'own', 'Mine');
  a.signal = true;
  await a.plans.sendWaiting();
  assert.equal(s.plans.size, 1);
  const [p] = s.plans.values();
  assert.equal(p.version, 2);
  assert.deepEqual((p.data as Content).lines, ['lane 1', 'lane 2']);
  assert.deepEqual((await a.plans.state()).told, []);
});

test('two coaches change the Game plan at once: the first stays, the second goes up as its own plan, and they are told', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('wc');
  await a.plans.send('wc', 'game', 'Game plan');
  await b.plans.update();
  await a.plans.update();
  const [g] = s.plans.values();
  const copy = teamCopyId(g.id);
  a.draw(copy, 'coach line');
  b.draw(copy, 'assistant line');
  await a.plans.send(copy, 'game', 'Game plan');
  await b.plans.send(copy, 'game', 'Game plan');
  const all = [...s.plans.values()];
  assert.deepEqual((all.find((p) => p.game)!.data as Content).lines, ['coach line']);
  const own = all.find((p) => !p.game)!;
  assert.deepEqual((own.data as Content).lines, ['assistant line']);
  assert.equal(own.byId, 'u2');
  assert.equal(own.layout, g.layout);
  assert.equal(own.layoutName, 'World Cup');
  const st = await b.plans.state();
  assert.match(st.told[0], /^Coach saved the Game plan before yours got there/);
  assert.equal((await b.plans.about(copy)).behind, true);
  // The copy catches up with one tap, with no second "my changes" layout.
  assert.equal(newer(st).length, 1);
  await b.plans.update();
  assert.deepEqual(b.lines(copy), ['coach line']);
  assert.equal([...b.layouts.values()].filter((l) => l.content.lines.includes('assistant line')).length, 1);
});

test('one field gets one Game plan, though each device has its own id for the layout', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('a-id');
  b.add('b-id');
  await a.plans.send('a-id', 'game', 'Game plan');
  await b.plans.check();
  const about = await b.plans.about('b-id');
  assert.equal(about.game?.by, 'Coach');
  b.draw('b-id', 'x');
  await b.plans.send('b-id', 'game', 'Game plan', about.game);
  assert.equal(s.plans.size, 1);
  const [g] = s.plans.values();
  assert.equal(g.version, 2);
  assert.equal(g.layout, 'a-id');
  assert.deepEqual(b.lines(teamCopyId(g.id)), ['x']);
  // A Game plan made with no signal, while someone else made one, becomes a plan of its own.
  const c = device(s, { ...coach, id: 'u9', name: 'Third' });
  c.add('c-id');
  await c.plans.check();
  await c.plans.send('c-id', 'game', 'Game plan');
  assert.equal([...s.plans.values()].filter((p) => p.game).length, 1);
  assert.equal(s.plans.size, 2);
});

test('fields with no bunkers are never taken for the same field', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('empty-a', 'Lanes', '');
  b.add('empty-b', 'Drills', '');
  await a.plans.send('empty-a', 'game', 'Game plan');
  await b.plans.send('empty-b', 'game', 'Game plan');
  assert.deepEqual([...s.plans.values()].map((p) => p.layout), ['empty-a', 'empty-b']);
});

test('drawing on a team copy is kept as your own layout when a newer plan replaces it', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, player);
  a.add('wc');
  await a.plans.send('wc', 'own', 'Break');
  await b.plans.update();
  const copy = teamCopyId([...s.plans.keys()][0]);
  b.draw(copy, 'player line');
  a.draw('wc', 'coach line');
  await a.plans.send('wc', 'own', 'Break');
  await b.plans.update();
  assert.deepEqual(b.lines(copy), ['coach line']);
  assert.ok([...b.layouts.values()].some((l) => l.name.endsWith('(my changes)') && l.content.lines[0] === 'player line'));
  assert.match((await b.plans.state()).told[0], /Your changes are kept/);
});

test('a removed plan says so, and is never sent under its old id', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, player);
  a.add('wc');
  await a.plans.send('wc', 'own', 'Break');
  await b.plans.update();
  const [first] = s.plans.values();
  await a.plans.remove((await a.plans.state()).list!.plans[0]);
  assert.equal(s.plans.size, 0);
  assert.ok(a.layouts.has('wc'), 'your own layout stays');
  await b.plans.check();
  assert.equal((await b.plans.state()).links[0].gone, true);
  await a.plans.send('wc', 'own', 'Break');
  assert.notEqual([...s.plans.keys()][0], first.id);
  await b.plans.clear(first.id);
  assert.equal(b.layouts.has(teamCopyId(first.id)), false);
});

test('a plan that changed since you looked is not removed', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('wc');
  await a.plans.send('wc', 'game', 'Game plan');
  await b.plans.check();
  const seen = (await b.plans.state()).list!.plans[0];
  a.draw('wc', 'x');
  await a.plans.send('wc', 'game', 'Game plan', (await a.plans.about('wc')).game);
  await b.plans.remove(seen);
  assert.equal(s.plans.size, 1);
  assert.match((await b.plans.state()).told[0], /wasn’t removed/);
});

test('signed out or no signal: the saved copy stays, and what waits keeps waiting', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, player);
  a.add('wc');
  a.draw('wc', 'x');
  await a.plans.send('wc', 'own', 'Break');
  await b.plans.update();
  b.who = null;
  assert.equal(await b.plans.check(), 'signed-out');
  b.signal = false;
  assert.equal(await b.plans.check(), 'away');
  const id = [...s.plans.keys()][0];
  assert.equal(await b.plans.open(id), teamCopyId(id));
  assert.deepEqual(b.lines(teamCopyId(id)), ['x']);
  assert.ok((await b.plans.state()).list!.at > 0);
});

test('a refused plan is told once, and the next one still goes', async () => {
  const s = standIn();
  const a = device(s, player);
  a.add('wc');
  a.add('other', 'Other', 'o');
  await a.plans.check();
  a.who = viewer; // the level was turned down since
  await a.plans.send('wc', 'own', 'Break');
  const [w] = (await a.plans.state()).waiting;
  assert.equal(w.refused, 'You can’t send plans yet.');
  const before = a.sent;
  await a.plans.sendWaiting();
  assert.equal(a.sent, before, 'it isn’t tried over and over');
  a.who = player;
  await a.plans.send('other', 'own', 'Other plan');
  assert.equal(s.plans.size, 1);
  await a.plans.forget(w.seq);
  assert.equal((await a.plans.state()).waiting.length, 0);
});

test('a plan from a newer Dodgy, or one that isn’t a plan, leaves the copy here alone', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, player);
  a.add('wc');
  await a.plans.send('wc', 'own', 'Break');
  await b.plans.update();
  const [p] = s.plans.values();
  const copy = teamCopyId(p.id);
  Object.assign(p, { version: 2, needs: '99.0' });
  assert.equal(await b.plans.update(), 0);
  assert.deepEqual(b.lines(copy), []);
  Object.assign(p, { needs: NEEDS, data: { hello: 1 } });
  assert.equal(await b.plans.update(), 0);
  assert.deepEqual(b.lines(copy), []);
  assert.match((await b.plans.state()).told[0], /couldn’t be opened/);
});

test('versions compare part by part, and this Dodgy opens what it sends', () => {
  assert.equal(tooNew('3.100', 'v3.72'), true);
  assert.equal(tooNew('3.9', 'v3.71'), false);
  assert.equal(tooNew('3.71', 'v3.71'), false);
  assert.equal(tooNew('4', 'v3.71.2'), true);
  assert.equal(tooNew(NEEDS), false);
});

test('odd answers are dropped, and the hash ignores the order things were saved in', () => {
  assert.equal(cleanInfo({ id: '../x', layout: 'a', version: 1 }), null);
  assert.equal(cleanInfo({ id: 'a', layout: 'a', version: '1' }), null);
  assert.equal(hashOf({ a: 1, b: { c: 2, d: 3 } }), hashOf({ b: { d: 3, c: 2 }, a: 1 }));
  assert.notEqual(hashOf({ a: [1, 2] }), hashOf({ a: [2, 1] }));
  assert.equal(canChange({ game: true, byId: 'u3' }, { me: 'u3', level: 'send' }), false, 'the Game plan goes by level');
});

test('a device where nobody opened the team’s app never asks for plans', () => {
  const m = new Map<string, string>();
  const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  assert.equal(usesTeam(store), false);
  setUsesPlans(true, store);
  assert.equal(usesTeam(store), true);
});

test('parts left out of your own plan never leave this device, and people who had them are told', async () => {
  const s = standIn();
  const a = device(s, player);
  const b = device(s, viewer);
  a.add('wc');
  a.draw('wc', 'lane 1');
  a.layouts.get('wc')!.content.zones = ['secret zone'];
  await a.plans.send('wc', 'own', 'Mine');
  await b.plans.update();
  await a.plans.send('wc', 'own', 'Mine', undefined, ['zones']);
  const [p] = s.plans.values();
  assert.ok(!JSON.stringify(p.data).includes('secret'));
  const about = await a.plans.about('wc');
  assert.deepEqual([about.leftOut, about.changed], [['zones'], false], 'the next send remembers, and it isn’t called changed');
  assert.deepEqual(a.layouts.get('wc')!.content.zones, ['secret zone'], 'yours keeps them');
  await b.plans.update();
  assert.deepEqual(b.layouts.get(teamCopyId(p.id))!.content.zones, []);
  assert.match((await b.plans.state()).told[0], /Player left zones out of the newer “Mine”/);
});

test('the Game plan keeps the parts a coach leaves out, sent with or without signal', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('wc');
  a.layouts.get('wc')!.content.zones = ['team zone'];
  await a.plans.send('wc', 'game', 'Game plan');
  b.add('mine', 'My World Cup');
  b.draw('mine', 'new lane');
  b.layouts.get('mine')!.content.zones = ['my zone'];
  await b.plans.check();
  const { game } = await b.plans.about('mine');
  b.signal = false;
  await b.plans.send('mine', 'game', 'Game plan', game, ['zones']);
  b.signal = true;
  await b.plans.sendWaiting();
  const [p] = s.plans.values();
  assert.equal(p.version, 2);
  assert.deepEqual(p.data, { bunkers: 'wc', lines: ['new lane'], zones: ['team zone'] });
  assert.deepEqual(b.layouts.get(teamCopyId(p.id))!.content.zones, ['team zone'], 'the sender sees what the team has');
  assert.deepEqual(b.layouts.get('mine')!.content.zones, ['my zone']);
  await a.plans.update();
  assert.deepEqual(a.layouts.get(teamCopyId(p.id))!.content.zones, ['team zone']);

  // On the Game plan itself: a part changed here but left out is still kept here when a newer one comes.
  b.layouts.get(teamCopyId(p.id))!.content.zones = ['my zone 2'];
  await b.plans.send(teamCopyId(p.id), 'game', 'Game plan', undefined, ['zones']);
  assert.deepEqual((s.plans.get(p.id)!.data as Content).zones, ['team zone']);
  await a.plans.update();
  a.draw(teamCopyId(p.id), 'a lane');
  await a.plans.send(teamCopyId(p.id), 'game', 'Game plan');
  await b.plans.update();
  assert.ok([...b.layouts.values()].some((l) => l.content.zones?.[0] === 'my zone 2'));
});

test('a clash with parts left out sends your own plan without them, never the team’s', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('wc');
  a.layouts.get('wc')!.content.zones = ['team zone'];
  await a.plans.send('wc', 'game', 'Game plan');
  b.add('mine');
  b.layouts.get('mine')!.content.zones = ['my zone'];
  await b.plans.check();
  const { game } = await b.plans.about('mine');
  await a.plans.send('wc', 'game', 'Game plan', (await a.plans.about('wc')).game);
  await b.plans.send('mine', 'game', 'Game plan', game, ['zones']);
  const own = [...s.plans.values()].find((p) => !p.game)!;
  assert.deepEqual((own.data as Content).zones, []);
});

test('one lane left out: the rest goes, and only someone who had it hears about it', async () => {
  const s = standIn();
  const a = device(s, player);
  const b = device(s, viewer);
  const c = device(s, coach);
  a.add('wc');
  a.draw('wc', 'one');
  a.draw('wc', 'two');
  await a.plans.send('wc', 'own', 'Mine');
  await b.plans.update();
  await a.plans.send('wc', 'own', 'Mine', undefined, ['lanes:two', 'lanes:deleted']);
  const [p] = s.plans.values();
  assert.deepEqual((p.data as Content).lines, ['one']);
  assert.deepEqual((await a.plans.about('wc')).leftOut, ['lanes:two']);
  await b.plans.update();
  await c.plans.update();
  assert.match((await b.plans.state()).told[0], /left 1 shooting lane out/);
  assert.deepEqual((await c.plans.state()).told, []);
});

test('a copy open on the field is never changed or deleted under it (found by the check of PR 294)', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('wc');
  await a.plans.send('wc', 'game', 'Game plan');
  await b.plans.update();
  const [p] = s.plans.values();
  const copy = teamCopyId(p.id);
  a.draw('wc', 'new');
  await a.plans.send('wc', 'game', 'Game plan', (await a.plans.about('wc')).game);

  // Opened while the newer one is on its way.
  const coming = b.plans.update();
  const open = b.plans.hold(copy);
  await open.ready;
  assert.equal(await coming, 0);
  assert.deepEqual(b.lines(copy), []);
  assert.equal(newer(await b.plans.state()).length, 1, 'and it still says there is a newer one');
  open.release();
  assert.equal(await b.plans.update(), 1);
  assert.deepEqual(b.lines(copy), ['new']);

  // Sent from your own layout, landing while the copy is open.
  b.add('mine');
  b.draw('mine', 'mine');
  const { game } = await b.plans.about('mine');
  b.signal = false;
  await b.plans.send('mine', 'game', 'Game plan', game);
  const again = b.plans.hold(copy);
  await again.ready;
  b.signal = true;
  await b.plans.sendWaiting();
  assert.equal(s.plans.get(p.id)!.version, 3);
  assert.deepEqual(b.lines(copy), ['new']);
  assert.equal((await b.plans.about(copy)).behind, true, 'so the old one can’t be sent over it');
  await b.plans.remove(s.plans.get(p.id)!);
  assert.deepEqual(b.lines(copy), ['new'], 'nor deleted');
  assert.equal((await b.plans.state()).links[0].gone, true);
  again.release();
  await b.plans.clear(p.id);
  assert.equal(b.lines(copy), undefined);
});

test('a waiting plan waits for the person who sent it, never going as someone else’s', async () => {
  const s = standIn();
  const d = device(s, player);
  d.add('wc');
  await d.plans.check();
  d.signal = false;
  await d.plans.send('wc', 'own', 'Player’s');
  d.signal = true;
  d.who = coach;
  await d.plans.check();
  assert.equal(s.plans.size, 0);
  // Someone else's send isn't held up, and a sign-in this device hasn't noticed yet doesn't mix them up.
  d.add('two', 'Two', 'other');
  await d.plans.send('two', 'own', 'Coach’s');
  d.who = coach2;
  await d.plans.send('two', 'own', 'Assistant’s');
  assert.deepEqual([...s.plans.values()].map((p) => [p.name, p.by]), [['Coach’s', 'Coach'], ['Assistant’s', 'Assistant']]);
  d.who = player;
  await d.plans.check();
  assert.deepEqual([...s.plans.values()].map((p) => p.by), ['Coach', 'Assistant', 'Player']);
  assert.equal((await d.plans.state()).waiting.length, 0);
});

test('one person on two devices keeps one plan', async () => {
  const s = standIn();
  const phone = device(s, player);
  const pad = device(s, player);
  phone.add('wc');
  await phone.plans.send('wc', 'own', 'Mine');
  await pad.plans.check();
  const [p] = s.plans.values();
  const copy = (await pad.plans.open(p.id))!;
  pad.draw(copy, 'from the iPad');
  await pad.plans.send(copy, 'own', 'Mine');
  await phone.plans.update();
  assert.deepEqual(phone.lines('wc'), [], 'the phone’s own layout is never touched');
  const about = await phone.plans.about('wc');
  assert.deepEqual([about.older, about.link?.id], [true, p.id], 'and it says it’s the older one');
  phone.draw('wc', 'from the phone');
  await phone.plans.send('wc', 'own', 'Mine');
  assert.equal(s.plans.size, 1);
  assert.deepEqual((s.plans.get(p.id)!.data as Content).lines, ['from the phone']);
  assert.equal(phone.lines(copy), undefined, 'the copy it no longer needs is gone');
  assert.equal((await phone.plans.about('wc')).older, false);
});

test('your own notes on a copy are kept when it’s deleted', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, viewer);
  a.add('wc');
  await a.plans.send('wc', 'own', 'Mine');
  await b.plans.update();
  const [p] = s.plans.values();
  b.layouts.get(teamCopyId(p.id))!.personal = 'watch the snake';
  await a.plans.remove(p);
  await b.plans.check();
  await b.plans.clear(p.id);
  assert.equal(b.lines(teamCopyId(p.id)), undefined);
  assert.deepEqual([...b.layouts.values()].map((l) => l.personal), ['watch the snake']);
  assert.match((await b.plans.state()).told[0], /notes of your own/);
});

test('replacing the Game plan with every line switched off keeps all of its lines, and what it has that you don’t', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('wc');
  a.draw('wc', 'A');
  a.draw('wc', 'B');
  a.layouts.get('wc')!.content.zones = ['team zone'];
  await a.plans.send('wc', 'game', 'Game plan');
  b.add('mine');
  b.draw('mine', 'D');
  b.draw('mine', 'E');
  await b.plans.check();
  const send = async (out: Array<`lanes:${string}`>) => b.plans.send('mine', 'game', 'Game plan', (await b.plans.about('mine')).game, out);
  const [p] = s.plans.values();
  await send(['lanes:D', 'lanes:E']);
  assert.deepEqual([(s.plans.get(p.id)!.data as Content).lines, (s.plans.get(p.id)!.data as Content).zones], [['A', 'B'], ['team zone']]);
  await send(['lanes:D']);
  assert.deepEqual([(s.plans.get(p.id)!.data as Content).lines, (s.plans.get(p.id)!.data as Content).zones], [['E'], ['team zone']]);
});

test('a new Game plan isn’t called short of parts nobody drew', async () => {
  const s = standIn();
  const a = device(s, coach);
  a.add('wc');
  a.draw('wc', 'A');
  await a.plans.send('wc', 'game', 'Game plan');
  assert.deepEqual((await a.plans.state()).links[0].leftOut, []);
});

test('the Dodgy turns red for a newer plan, says which, and never only because the last check is old', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, viewer);
  a.add('wc');
  await a.plans.send('wc', 'game', 'Game plan');
  await a.plans.send('wc', 'own', 'Break one');
  const news = async () => planNews(await b.plans.state());
  assert.equal(await news(), null);
  await b.plans.check();
  assert.deepEqual(await news(), { title: 'Update plans', detail: 'Game plan and Break one', get: true });
  await b.plans.update();
  assert.equal(await news(), null);
  b.signal = false;
  await b.plans.check();
  assert.equal(await news(), null);
  b.signal = true;
  const [p] = s.plans.values();
  Object.assign(p, { version: 2, needs: '99.0' });
  await b.plans.check();
  assert.deepEqual(await news(), { title: 'See new plans', detail: 'They need a newer Dodgy', get: false });
});

test('someone turned down to view only during a send is view only here right away', async () => {
  const s = standIn();
  const d = device(s, player);
  d.add('wc');
  await d.plans.check();
  d.beforeSave = () => void (d.who = { ...player, level: 'view' });
  await d.plans.send('wc', 'own', 'Mine');
  const st = await d.plans.state();
  assert.equal(st.waiting[0].refused, 'You can’t send plans yet.');
  assert.equal(st.list?.level, 'view');
});

test('a plan that can’t be opened doesn’t keep the Dodgy red, until there’s a newer one (found by the check of PR 294)', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('wc');
  await a.plans.send('wc', 'game', 'Game plan');
  await b.plans.update();
  const [p] = s.plans.values();
  Object.assign(p, { version: 2, data: {} });
  await b.plans.check();
  assert.ok(planNews(await b.plans.state())?.get);
  assert.equal(await b.plans.update(), 0);
  assert.equal(planNews(await b.plans.state())?.title, 'Check team plans');
  await b.plans.hush();
  assert.equal(planNews(await b.plans.state()), null);
  const again = b.reopen();
  await again.check();
  assert.equal(planNews(await again.state()), null, 'also after closing Dodgy');
  assert.equal((await again.about(teamCopyId(p.id))).behind, true, 'and the older copy here still can’t be sent over it');
  Object.assign(p, { version: 3, data: { bunkers: 'wc', lines: ['fixed'] } });
  await again.check();
  assert.ok(planNews(await again.state())?.get);
  assert.equal(await again.update(), 1);
  assert.deepEqual(b.lines(teamCopyId(p.id)), ['fixed']);
});

test('a changed copy never blocks sending from your own field again (AC’s T1, Dec 29)', async () => {
  const s = standIn();
  const a = device(s, player);
  const b = device(s, player);
  a.add('wc');
  await a.plans.send('wc', 'own', 'Mine');
  const [p] = s.plans.values();
  const copy = teamCopyId(p.id);
  await b.plans.check();
  await b.plans.open(p.id);
  b.draw(copy, 'from the iPhone');
  await b.plans.send(copy, 'own', 'Mine');
  await a.plans.update();
  a.draw(copy, 'drawn on the copy');
  a.draw('wc', 'lane 2');
  await a.plans.send('wc', 'own', 'Mine');
  assert.equal((await a.plans.state()).waiting.length, 0, 'it landed, so it isn’t waiting any more');
  assert.equal(a.lines(copy), undefined);
  assert.ok([...a.layouts.values()].some((l) => l.content.lines.includes('drawn on the copy')), 'what was drawn on the copy is kept');
  await a.plans.check();
  assert.deepEqual((s.plans.get(p.id)!.data as Content).lines, ['lane 2']);
});

test('a removed plan’s changed copy goes, and the changes are kept (AC’s T1, Dec 29)', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('wc');
  await a.plans.send('wc', 'game', 'Game plan');
  await b.plans.update();
  const [p] = (await b.plans.state()).list!.plans;
  const copy = teamCopyId(p.id);
  b.draw(copy, 'mine');
  await b.plans.remove(p);
  assert.equal(s.plans.size, 0);
  assert.equal(b.lines(copy), undefined);
  assert.equal((await b.plans.state()).links.length, 0);
  assert.ok([...b.layouts.values()].some((l) => l.content.lines.includes('mine')));
});

test('taking down your plan never deletes the layout it was sent from, even a teammate’s copy (found by the check of PR 350)', async () => {
  const s = standIn();
  const a = device(s, coach);
  const b = device(s, coach2);
  a.add('wc');
  await a.plans.send('wc', 'own', 'Break one');
  await b.plans.update();
  const [theirs] = s.plans.keys();
  const copy = teamCopyId(theirs);
  await b.plans.send(copy, 'own', 'Mine');
  b.draw(copy, 'drawn after sending');
  const mine = (await b.plans.state()).list!.plans.find((p) => p.byId === coach2.id)!;
  await b.plans.remove(mine);
  assert.ok(b.lines(copy)?.includes('drawn after sending'));
});
