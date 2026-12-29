import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import type { VoicePlayer } from './voice.ts';

// The app's own files import each other without ".ts" (and JSON plainly); let Node load them the way Vite does.
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; }
}
export async function load(u, c, next) { return next(u, u.endsWith('.json') ? { ...c, importAttributes: { type: 'json' } } : c); }`),
);

let say: (text: string, id?: string) => string;
let hint: string[];
before(async () => {
  const { spokenPlaces } = await import('./voicePlaces.ts');
  const { parseVoice, hintWords } = await import('./voice.ts');
  const { wc26Bunkers } = await import('./seedWorldCup2026.ts');
  const { DEFAULT_LIBRARY } = await import('../lib/library.ts');
  const P = (team: 'A' | 'B', number: string, name: string): VoicePlayer => ({ team, player: name, number, name, alive: true, side: team === 'A' ? 'left' : 'right' });
  const ctx = (id: string) => ({
    players: [P('A', '7', 'Ricky Moran'), P('A', '50', 'Chris Caputo'), P('B', '4', 'Cody Chong')],
    places: spokenPlaces({ id, bunkers: wc26Bunkers(), zones: [] } as never, DEFAULT_LIBRARY),
    teamNames: { A: 'New Jersey Leverage', B: 'Royal City Seadogs' },
  });
  hint = hintWords(ctx('worldcup-2026'));
  // "x,y" of the bunker, "?" when it's only suggested, or the reason it stays text.
  say = (text, id = 'worldcup-2026') => {
    const c = parseVoice(text, ctx(id));
    const m = c.cmds[0];
    return m?.kind === 'move' ? `${Math.round(m.to.x)},${Math.round(m.to.y)}${c.maybe ? '?' : ''} ${m.to.as ?? m.to.name}` : (c.why ?? '');
  };
});

test('the clover, temples, and snake side bunkers by every name people use', () => {
  for (const n of ['plus', 'snake plus', 'star', 'starfish', 'X', 'Xbox', 'X-box', 'four-point', 'four point', 'diamond', 'butthole']) assert.equal(say(`Moran to the ${n}`), '53,104 clover', n);
  assert.equal(say('Moran to the snake Aztec'), '22,98 temple');
  assert.equal(say('Moran to the Aztec'), '22,98 temple');
  assert.equal(say('Moran to the tall Aztec'), '32,50 maya');
  assert.equal(say('Moran to the snake wedge'), '57,74 center wedge');
  assert.equal(say('Moran to the mini wedge'), '57,92 mini wedge');
  assert.equal(say('Moran to the snake brick'), '75,65 middle brick');
  assert.equal(say('Moran to their snake plus'), '97,104 clover');
});

test('World Cup 2026 has its own snake numbers; other layouts count the beams as before', () => {
  assert.equal(say('Moran to snake 1'), '22,98 snake 1');
  assert.equal(say('Moran to S1'), '22,98 snake 1');
  assert.equal(say('Moran to S one'), '22,98 snake 1');
  assert.equal(say('Moran to snake 3'), '69,102 snake 3');
  assert.equal(say('Moran to snake 4'), '81,102 snake 4');
  assert.equal(say('Chong to snake 1'), '128,98 snake 1');
  assert.equal(say('Moran to snake 1', 'another'), '30,99 snake 1');
});

test('a name that could be two bunkers is suggested or asked about, never decided', () => {
  assert.equal(say('Moran to the fifty brick'), '75,40? dorito brick');
  assert.equal(say('Moran to the 50 brick'), '75,40? dorito brick');
  assert.match(say('Moran to the brick'), /snake brick or Dorito brick/);
  assert.match(say('Moran to the 50 pin'), /snake pin or Dorito pin/);
  assert.match(say('Moran to the mini brick'), /Which mini brick/);
  assert.equal(say('Moran to the far wedge'), '93,74? center wedge');
  assert.equal(say('Moran to the other wedge'), '93,74? center wedge');
});

test('names not settled yet stay text', () => {
  for (const n of ['snake tower', 'snake beams', 'three']) assert.ok(!/^\d/.test(say(`Moran to the ${n}`)), n);
});

test('slang stays out of the hint, so the players’ names still fit in it', () => {
  assert.ok(hint.includes('Clover'));
  assert.ok(!hint.some((w) => /starfish|aztec|butthole/i.test(w)));
});

test('World Cup 2026: the tower, the gateway, and beam 1; and home on any layout', () => {
  for (const n of ['tower', 'Dorito tower', 'Dorito side tower', 'alpha', 'tall tower']) assert.equal(say(`Moran to ${n}`), '32,50 maya', n);
  assert.equal(say('Moran to the yellow tower'), '52,28 yellow tower');
  for (const n of ['gateway', 'snake mini W', 'snake entrance', 'snake side mini wall']) assert.equal(say(`Moran to the ${n}`), '69,102 mini wall 2', n);
  assert.match(say('Moran to the mini W'), /Which mini w/);
  assert.equal(say('Moran to snake beam one'), '30,99 beam 1');
  assert.doesNotMatch(say('Moran to alpha', 'another'), /^\d/);
  for (const n of ['home', 'back center', 'BC', 'BCS', 'BC alpha', 'BC-home']) assert.equal(say(`Moran to ${n}`, 'another'), '11,60 home', n);
});

test('the bunker they shot at isn’t where they went, and two places are never picked between', () => {
  assert.equal(say('Moran to snake 1 shooting the Dorito brick'), '22,98 snake 1');
  assert.equal(say('Moran from the plus to the snake brick'), '75,65 middle brick');
  assert.match(say('Moran around the snake wedge to the 50 brick'), /Two bunkers/);
});

test('Dorito numbers count the baby Dorito, and a plain Dorito is never the baby', async () => {
  assert.equal(say('Moran to Dorito 1'), '23,23 dorito 1');
  assert.equal(say('Moran to Dorito 2'), '37,18 dorito 2');
  assert.equal(say('Moran to the baby Dorito'), '37,18 baby dorito');
  assert.equal(say('Moran to Dorito 3'), '50,14 dorito 3');
  assert.equal(say('Moran to Dorito 4', 'another'), '67,14 dorito 4');
  assert.equal(say('Chong to Dorito 3'), '100,14 dorito 3');
  assert.match(say('Moran to the Dorito'), /Which dorito/);
  const { placesFrom, numbered } = await import('./voicePlaces.ts');
  const { DEFAULT_LIBRARY } = await import('../lib/library.ts');
  const B = (typeId: string, x: number) => ({ id: typeId + x, typeId, x, y: 20 });
  const got = placesFrom({ bunkers: [B('dorito', 50), B('babydorito', 30)], zones: [] } as never, DEFAULT_LIBRARY);
  assert.equal(got.find((p) => p.name === 'dorito')?.x, 50);
  assert.equal(numbered(got.filter((p) => p.x === 30).map((p) => p.name)), 'dorito 1');
});

test('a scout’s own names for bunkers work, beat the usual ones, and ours still work', async () => {
  const { spokenPlaces, withMine } = await import('./voicePlaces.ts');
  const { parseVoice, hintWords } = await import('./voice.ts');
  const { wc26Bunkers } = await import('./seedWorldCup2026.ts');
  const { DEFAULT_LIBRARY } = await import('../lib/library.ts');
  const { nameMine } = await import('./myNames.ts');
  const layout = { id: 'worldcup-2026', bunkers: wc26Bunkers(), zones: [] } as never as import('../lib/types.ts').Layout;
  const at = (type: string, x: number) => layout.bunkers.find((b) => b.typeId === type && Math.abs(b.x - x) < 1)!;
  // "Tower" is usually the maya near home: this scout means the clover. The code on the can stays.
  let mine = nameMine({}, at('clover', 53.3), 'Tower');
  mine = nameMine(mine, at('can', 12), "Joe's Fridge-box");
  const player: VoicePlayer = { team: 'A', player: 'm', number: '7', name: 'Ricky Moran', alive: true, side: 'left' };
  const usual = spokenPlaces(layout, DEFAULT_LIBRARY);
  const ctx = { players: [player], places: withMine(usual, layout, mine), teamNames: { A: 'New Jersey Leverage', B: 'Royal City Seadogs' } };
  const say2 = (t: string) => {
    const c = parseVoice(t, ctx);
    return c.cmds[0]?.kind === 'move' ? `${Math.round(c.cmds[0].to.x)},${Math.round(c.cmds[0].to.y)} ${c.cmds[0].to.as}` : c.why;
  };
  assert.equal(say2('Moran to the tower'), '53,104 clover');
  assert.equal(say2('Moran to their tower'), '97,104 clover');
  assert.equal(say2("Moran to Joe's fridge box"), `12,35 ${at('can', 12).name!.toLowerCase()}`);
  assert.equal(parseVoice(`Moran to ${at('can', 12).name}`, ctx).cmds[0]?.kind, 'move', 'our code still works');
  assert.ok(hintWords(ctx).includes('Tower'));
  assert.equal(withMine(usual, layout, {}), usual);
});

test('a scout’s own name can hold any words, and never puts a player out by itself', async () => {
  const { spokenPlaces, withMine } = await import('./voicePlaces.ts');
  const { callsFrom } = await import('./voice.ts');
  const { wc26Bunkers } = await import('./seedWorldCup2026.ts');
  const { DEFAULT_LIBRARY } = await import('../lib/library.ts');
  const { nameMine } = await import('./myNames.ts');
  const layout = { id: 'worldcup-2026', bunkers: wc26Bunkers(), zones: [] } as never as import('../lib/types.ts').Layout;
  const at = (type: string, x: number) => layout.bunkers.find((b) => b.typeId === type && Math.abs(b.x - x) < 1)!;
  const P = (team: 'A' | 'B', number: string, name: string): VoicePlayer => ({ team, player: name, number, name, alive: true, side: team === 'A' ? 'left' : 'right' });
  const heard = (names: Array<[string, number, string]>, text: string) => {
    const mine = names.reduce((m, [t, x, n]) => nameMine(m, at(t, x), n), {});
    const ctx = { players: [P('A', '4', 'Matt Jackson'), P('A', '7', 'Alec Holland'), P('B', '12', 'Alex Goldman')], places: withMine(spokenPlaces(layout, DEFAULT_LIBRARY), layout, mine), teamNames: { A: 'Seattle Uprising', B: 'Tampa Bay Damage' } };
    return callsFrom(text, ctx).map((c) => `${c.said}: ${c.cmds.map((m) => m.kind + (m.kind === 'move' ? ` ${Math.round(m.to.x)},${Math.round(m.to.y)} ${m.to.name}` : 'who' in m ? ` ${m.who.number}${'by' in m && m.by ? ` by ${m.by.number}` : ''}` : '')).join(' + ') || c.why}`);
  };
  const can = (n: string): Array<[string, number, string]> => [['can', 12, n]];
  assert.deepEqual(heard(can('Dead box'), 'Holland to the dead box'), ['Holland to the dead box: move 12,35 dead box']);
  assert.deepEqual(heard(can('Dead box'), 'Holland out at the dead box.'), ['Holland out at the dead box.: out 7']);
  assert.deepEqual(heard(can('Dead box'), 'Holland out. Goldman dead'), ['Holland out.: out 7', 'Goldman dead: out 12']);
  assert.deepEqual(heard(can('Shot glass'), 'Holland to the Shot Glass, Jackson out'), ['Holland to the Shot Glass: move 12,35 shot glass', 'Jackson out: out 4']);
  assert.deepEqual(heard(can('Shot glass'), 'Holland got shot at the shot glass by Goldman'), ['Holland got shot at the shot glass by Goldman: out 7 by 12']);
  assert.deepEqual(heard(can('Trade tower'), 'Holland to the trade tower'), ['Holland to the trade tower: move 12,35 trade tower']);
  assert.deepEqual(heard(can('Salt and Pepper'), 'Holland to Salt and Pepper and Jackson out'), ['Holland to Salt and Pepper: move 12,35 salt and pepper', 'Jackson out: out 4']);
  // Called only by an out word: it's a bunker after "to the", and an out anywhere else.
  assert.deepEqual(heard(can('Dead'), 'Holland to the dead. Holland dead'), ['Holland to the dead.: move 12,35 dead', 'Holland dead: out 7']);
  for (const t of ['Holland to the cafe', 'Holland to the Café']) assert.deepEqual(heard(can('Café'), t), [`${t}: move 12,35 cafe`]);
  assert.deepEqual(heard(can('Fridge 2'), 'Holland to fridge two'), ['Holland to fridge two: move 12,35 fridge 2']);
  // The code "Yellow tower" isn't this scout's "Tower".
  assert.deepEqual(heard(can('Tower'), 'Holland to the yellow tower'), ['Holland to the yellow tower: move 52,28 yellow tower']);
  // Scout's own phrases still work, whatever the bunker is called.
  for (const t of ['Holland is back in', 'Holland back in']) assert.deepEqual(heard(can('Back'), t), [`${t}: notOut 7`]);
  assert.deepEqual(heard(can('Back'), 'Holland to the back'), ['Holland to the back: move 12,35 back']);
  for (const n of ['Mid', 'Game']) {
    assert.deepEqual(heard(can(n), 'Holland out. Mid game. Goldman out'), heard([], 'Holland out. Mid game. Goldman out'));
    assert.deepEqual(heard(can(n), 'Holland out mid game'), heard([], 'Holland out mid game'));
    assert.deepEqual(heard(can(n), `Holland to the ${n}`), [`Holland to the ${n}: move 12,35 ${n.toLowerCase()}`]);
  }
  for (const n of ['Seattle', 'Point', 'Seattle Uprising']) assert.deepEqual(heard(can(n), 'Seattle lost the point'), heard([], 'Seattle lost the point'));
  for (const [n, t] of [['Alive', 'Holland still alive'], ['Is out', 'Holland is out'], ['Got shot', 'Holland got shot by Goldman'], ['Bunkered', 'Holland got bunkered by Goldman']]) assert.deepEqual(heard(can(n), t), heard([], t));
  for (const t of ['Holland to fridge twelve', 'Holland to fridge 12']) assert.deepEqual(heard(can('Fridge Twelve'), t).map((x) => x.split(': ')[1].slice(0, 10)), ['move 12,35']);
  // Two bunkers with one name: it asks, without making names up.
  assert.deepEqual(heard([['can', 12, 'Box'], ['clover', 53.3, 'Box']], 'Holland to the box'), ['Holland to the box: Which Box? There are two'.replace('Box', 'box')]);
  // Named after a player: nobody is moved or put out by guesswork.
  assert.ok(!/out 7|move/.test(heard(can('Jackson'), 'Jackson out')[0]));
});
