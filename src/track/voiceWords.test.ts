import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// The app's own files import each other without ".ts" (and JSON plainly); let Node load them the way Vite does.
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; }
}
export async function load(u, c, next) { return next(u, u.endsWith('.json') ? { ...c, importAttributes: { type: 'json' } } : c); }`),
);

let run: (text: string, events?: unknown[]) => { rows: Array<{ status: string; label: string; why?: string; maybe?: string }>; events: Array<Record<string, unknown>>; removes: string[] };
let say: (text: string, events?: unknown[]) => string;
before(async () => {
  const { planCalls } = await import('./voicePlan.ts');
  const { callsFrom } = await import('./voice.ts');
  const P = (team: 'A' | 'B', player: string, number: string, name: string) => ({ team, player, number, name, alive: true, side: team === 'A' ? ('left' as const) : ('right' as const) });
  const players = [P('A', 'holland', '7', 'Alec Holland'), P('A', 'howe', '12', 'Shane Howe'), P('B', 'moran', '21', 'Zach Moran'), P('B', 'baskin', '33', 'Travis Baskin')];
  const place = (name: string, x: number, y: number) => ['left', 'right'].map((side) => ({ name, base: name.replace(/ \d$/, ''), side: side as 'left' | 'right', x: side === 'left' ? x : 150 - x, y }));
  const ctx = { players, places: [...place('snake 1', 30, 100), ...place('snake 2', 45, 100), ...place('dorito 1', 25, 20)], teamNames: { A: 'Seattle Uprising', B: 'New Jersey Leverage' }, us: 'A' as const };
  run = (text, events = []) => {
    let n = 0;
    const p = { id: 'p', sideA: 'left', lineupA: ['holland', 'howe'], lineupB: ['moran', 'baskin'], beats: [1, 0, 0], started: true, done: false, events } as never;
    const name = (_k: string, id: string) => id;
    return planCalls(p, callsFrom(text, ctx), { phase: 0, beat: 1 }, { pname: name, teamName: (k) => k, newId: () => 'e' + n++, placeName: (x) => (x === 27 ? 'snake 1' : undefined) }) as never;
  };
  // Who is out ("moran<holland" = shot by), and what else was saved; "?" = off until it's turned on; or why it stays text.
  say = (text, events) => {
    const r = run(text, events);
    const got = r.events.map((e) => (e.kind === 'out' ? `${e.player} out${e.by ? '<' + (e.by as { player: string }).player : ''}` : e.kind === 'note' ? `${e.player} ${e.fact}${e.spotUnknown ? '' : '@' + e.x}` : `${e.player} ${e.kind}@${e.x}`));
    return [...got, ...r.rows.filter((x) => x.maybe).map(() => '?'), ...r.rows.filter((x) => x.status === 'skip').map((x) => `(${x.why})`)].join(', ');
  };
});

test('every way to say someone is out', () => {
  for (const t of ['Got a ball in on Moran', 'Moran clipped', 'Moran got clipped', 'Moran is killed', 'Kill on Moran', 'The E-Lim on Moran', 'A G on Moran', 'Moran got bunkered', 'Moran got G’d']) assert.equal(say(t), 'moran out', t);
  for (const t of ['Holland got a ball in on Moran', 'Holland kills Moran', 'Holland G’s Moran', 'Holland bunkers Moran', 'Holland eliminates Moran', 'Holland with the kill on Moran', 'Moran bunkered by Holland', 'Moran clipped by Holland', 'Moran got killed by Holland']) assert.equal(say(t), 'moran out<holland', t);
});

test('"clipped" with no "by" could be either of them, so it is only suggested', () => {
  for (const t of ['Holland clipped Moran', 'Holland bunkered Moran', 'Holland eliminated Moran', 'Holland breaks Moran']) assert.equal(say(t), 'moran out<holland, ?', t);
  assert.match(run('Holland clipped Moran').rows[0].maybe!, /unless Alec Holland is the one who’s out/);
});

test('nobody is out when it isn’t said who, or that nobody was', () => {
  assert.match(say('Holland got a ball in on him'), /^\(/);
  assert.match(say('Moran bunkered'), /^\(/);
  assert.match(say('Holland didn’t kill Moran'), /^\(/);
  assert.doesNotMatch(say('Holland breaks to snake 1'), /out/);
  assert.equal(say('Holland breaks out to snake 1'), 'holland move@27');
  assert.doesNotMatch(say('Holland couldn’t get a ball out of his gun'), /^holland out/);
});

test('a trade puts both out, with no made-up shooter', () => {
  for (const t of ['Holland trades with Moran', 'Moran traded out with Holland', 'Holland and Moran trade', 'Alec Holland and Zach Moran traded']) assert.deepEqual(say(t).split(', ').sort(), ['holland out', 'moran out'], t);
  assert.match(say('Holland trades with Howe'), /Who traded/);
  assert.match(say('Holland trades'), /Who traded/);
  assert.doesNotMatch(say('Holland trades spots with Howe'), /out/);
  // One is in already; the other is new.
  const r = run('Holland trades with Moran', [{ id: 'x', kind: 'out', phase: 0, beat: 1, team: 'A', player: 'holland', x: 5, y: 50 }]);
  assert.equal(r.rows[0].status, 'add');
  assert.deepEqual(r.events.map((e) => e.player), ['moran']);
  // "Shot by" after a trade could be about either.
  assert.match(say('Holland trades with Moran. Shot by Baskin.'), /Who was shot by/);
  const pen = run('Holland trades with Moran, penalty on Moran');
  assert.deepEqual(pen.events.map((e) => e.kind), ['out', 'out', 'penalty']);
});

test('over the top, soup, and ref checks are their own records, and never an out', () => {
  for (const t of ['Holland pops the top', 'Holland popping the top', 'Holland shooting over the top', 'Holland shooting over the top at their snake 1']) assert.equal(say(t), 'holland top', t);
  for (const t of ['Holland shooting soup', 'Holland is shooting all soup', 'Holland has a barrel break', 'Holland paint is breaking in the barrel', 'Holland shooting soup at their snake 1']) assert.equal(say(t), 'holland soup', t);
  for (const t of ['Holland checked out, called clean', 'Holland gets checked, still in', 'Holland called clean', 'Ref check on Holland', 'Holland gets a paint check', 'Holland was inspected by a ref', 'The ref checks Holland out', 'Holland getting checked out in snake 1 is called clean', 'Ref checked Alec Holland out']) assert.match(say(t), /^(holland move@27, )?holland ref(@27)?$/, t);
  for (const t of ['Holland runs the wire', 'Holland running down the snake wire']) assert.equal(say(t), 'holland wire', t);
  assert.equal(say('Holland takes the highway'), 'holland highway');
  assert.equal(say('Holland checked, called out'), 'holland ref, holland out');
});

test('they are saved where the player is, and only where that’s known', () => {
  assert.equal(say('Holland in snake 1 popping the top'), 'holland move@27, holland top@27');
  assert.equal(say('Holland pops the top of snake 1'), 'holland move@27, holland top@27');
  assert.equal(say('Holland shooting soup from snake 1'), 'holland move@27, holland soup@27');
  assert.equal(say('Holland runs the wire to snake 2'), 'holland move@42, holland wire@42');
  const there = [{ id: 'm', kind: 'move', phase: 0, beat: 1, team: 'A', player: 'holland', x: 27, y: 100 }];
  assert.equal(say('Holland pops the top', there), 'holland top@27');
  assert.match(run('Holland pops the top', there).rows[0].label, /at snake 1/);
  assert.equal(say('Holland in snake 1 popping the top', there), 'holland top@27');
});

test('none of them is saved unless it was said about someone', () => {
  assert.match(say('They are shooting soup'), /^\(/);
  assert.match(say('Holland isn’t shooting soup'), /^\(/);
  assert.doesNotMatch(say('Holland came over the top of snake 1'), /top/);
  assert.doesNotMatch(say('Holland checks the corner'), /ref/);
  assert.doesNotMatch(say('Holland checked his gun'), /ref/);
  assert.doesNotMatch(say('Holland to snake 1'), /top|soup|ref|wire/);
});

test('a check on someone logged as out offers to put them back', () => {
  const r = run('Holland checked, not out', [{ id: 'x', kind: 'out', phase: 0, beat: 1, team: 'A', player: 'holland', x: 5, y: 50 }]);
  assert.deepEqual(r.removes, ['x']);
  assert.equal(r.rows[0].status, 'fix');
});

test('what the check of PR 333 found: an out is never lost, or made up', () => {
  assert.equal(say('Holland got shot over the top by Moran'), 'holland out<moran');
  assert.equal(say('Holland got shot over the top'), 'holland out');
  assert.equal(say('Moran shot over the top by Holland'), 'moran out<holland');
  assert.equal(say('Holland shot over the top'), 'holland top, ?');
  assert.equal(say('Holland is bunkered in at snake 1'), 'holland move@27');
  assert.equal(say('Holland got bunkered in snake 1'), 'holland out');
  for (const t of ['Holland didn’t trade with Moran', 'Holland almost traded with Moran', 'Holland traded gunfights with Moran', 'Holland traded balls with Moran', 'Holland nearly got a ball in on Moran', 'Holland almost killed Moran', 'Holland could have killed Moran', 'Moran almost out']) assert.doesNotMatch(say(t), /out(,|<|$)/, t);
});

test('a ref check that ends in an out is both', () => {
  for (const t of ['Holland paint check, out', 'Holland is being checked by the ref and is out', 'Ref checks Holland and calls him out', 'Ref checks Holland, out', 'Holland checked, he’s out', 'Holland checked, called out']) assert.equal(say(t), 'holland ref, holland out', t);
  assert.match(say('Holland to snake 1, out'), /Who is out/);
});

test('an added "s" is only nearly the name, unless it is “’s”', () => {
  assert.equal(say('Holland’s out'), 'holland out');
  assert.equal(say("Holland's out, shot by Moran"), 'holland out<moran');
  const r = run('Hollands out') as unknown as { rows: Array<{ near?: string[] }> };
  assert.deepEqual(r.rows[0].near, ['hollands']);
});
