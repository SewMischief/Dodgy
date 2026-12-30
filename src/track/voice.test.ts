import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callsFrom, parseVoice, splitCalls, type Ctx, type VoicePlayer } from './voice.ts';

const P = (team: 'A' | 'B', player: string, number: string, name: string): VoicePlayer => ({ team, player, number, name, alive: true });
const players = [
  P('A', 'a1', '7', 'Alec Holland'),
  P('A', 'a2', '12', 'Shane Howe'),
  P('A', 'a3', '4', 'Austin Woodward'),
  P('A', 'a4', '21', 'Ben Challenger'),
  P('B', 'b1', '12', 'Zach Moran'),
  P('B', 'b2', '9', 'Ricky Moran'),
  P('B', 'b3', '33', 'Travis Baskin'),
];
const ctx: Ctx = {
  players,
  places: [
    { name: 'snake 1', x: 40, y: 10 },
    { name: 'snake', x: 50, y: 10 },
    { name: 'dorito', x: 60, y: 110 },
    { name: 'cake', x: 75, y: 60 },
  ],
  teamNames: { A: 'Seattle Uprising', B: 'New Jersey Leverage' },
  us: 'A',
};
const kinds = (t: string, c: Ctx = ctx) => parseVoice(t, c).cmds.map((x) => x.kind);

test('a move names the player and the bunker', () => {
  const c = parseVoice('Ben Challenger to snake one.', ctx);
  assert.equal(c.why, undefined);
  assert.deepEqual(c.cmds.map((x) => x.kind), ['move']);
  const m = c.cmds[0] as { who: VoicePlayer; to: { name: string } };
  assert.equal(m.who.name, 'Ben Challenger');
  assert.equal(m.to.name, 'snake 1');
});

test('a last name alone is enough when only one player has it', () => {
  const c = parseVoice('Then Challenger to snake 1.', ctx);
  assert.equal((c.cmds[0] as { who: VoicePlayer }).who.name, 'Ben Challenger');
});

test('never guesses: a number two players wear stays plain text', () => {
  const c = parseVoice('12 out at the cake', ctx);
  assert.deepEqual(c.cmds, []);
  assert.match(c.why ?? '', /more than one player/);
});

test('saying the team settles a shared number', () => {
  const c = parseVoice('Number 12 from Leverage is out', ctx);
  assert.equal((c.cmds[0] as { who: VoicePlayer }).who.name, 'Zach Moran');
});

test('a shared last name stays plain text', () => {
  assert.match(parseVoice('Moran to the cake', ctx).why ?? '', /more than one/);
  assert.equal((parseVoice('Ricky Moran to the cake', ctx).cmds[0] as { who: VoicePlayer }).who.name, 'Ricky Moran');
});

test('out, with who shot them', () => {
  const c = parseVoice('Travis Baskin got shot by Austin Woodward', ctx);
  const o = c.cmds[0] as { kind: string; who: VoicePlayer; by: VoicePlayer };
  assert.equal(o.kind, 'out');
  assert.equal(o.who.name, 'Travis Baskin');
  assert.equal(o.by.name, 'Austin Woodward');
});

test('a call with no one named uses the selected player, or asks', () => {
  assert.match(parseVoice('out at the dorito', ctx).why ?? '', /Who is out/);
  assert.deepEqual(kinds('out at the dorito', { ...ctx, who: players[0] }), ['out']);
});

test('penalty, phase words, and the winner', () => {
  assert.deepEqual(kinds('Penalty on Alec Holland'), ['penalty']);
  assert.deepEqual(kinds('Mid game, Shane Howe was eliminated at the cake'), ['phase', 'out']);
  assert.deepEqual(parseVoice('We won the point.', ctx).cmds, [{ kind: 'won', team: 'A' }]);
  assert.deepEqual(parseVoice('They took the point', ctx).cmds, [{ kind: 'won', team: 'B' }]);
  assert.deepEqual(parseVoice('Leverage won the point', ctx).cmds, [{ kind: 'won', team: 'B' }]);
});

test('nonsense stays plain text', () => {
  const c = parseVoice('Penil de Anjor Eden', ctx);
  assert.deepEqual(c.cmds, []);
  assert.ok(c.why);
});

test('a retelling splits into calls', () => {
  const said =
    'Off the break, Alec Holland ran to the snake and Shane Howe took the Dorito. Number 12 from Leverage got shot by Austin Woodward on the break. Midgame, Ricky Moran was eliminated at the cake. We won the point.';
  assert.deepEqual(splitCalls(said, ctx), [
    'Off the break, Alec Holland ran to the snake',
    'Shane Howe took the Dorito.',
    'Number 12 from Leverage got shot by Austin Woodward on the break.',
    'Midgame, Ricky Moran was eliminated at the cake.',
    'We won the point.',
  ]);
  const calls = callsFrom(said, ctx);
  assert.deepEqual(
    calls.map((c) => c.cmds.map((x) => x.kind).join('+')),
    ['phase+move', 'move', 'phase+out', 'phase+out', 'won'],
  );
});

test('a piece that names no one is its own line; a short tail stays with its call', () => {
  assert.deepEqual(splitCalls('Shot by Austin Woodward and it bounced', ctx), ['Shot by Austin Woodward', 'it bounced']);
  assert.deepEqual(splitCalls('Alec Holland to the snake, shooting.', ctx), ['Alec Holland to the snake, shooting.']);
});

test('words about players who aren’t on the field never glue onto someone’s call', () => {
  const said = 'Shane Howe took the Dorito, numbered well from leverage but shot blasting Nobody on the break, Nathan Schroder was eliminated at the kick';
  const calls = callsFrom(said, ctx);
  assert.deepEqual(calls.map((c) => c.cmds.map((x) => x.kind).join('+') || 'text'), ['move', 'text', 'text']);
});

test('a run-on retelling with only commas still splits, and never pins one call on the wrong player', () => {
  // What the model really heard from a sample retelling.
  const said = 'Shane Howe took the Dorito, numbered well from leverage but shot blasting Woodward on the break, mid game, Ricky Moran was eliminated at the cake, we went the point.';
  assert.deepEqual(splitCalls(said, ctx), [
    'Shane Howe took the Dorito',
    'numbered well from leverage but shot blasting Woodward on the break',
    'mid game, Ricky Moran was eliminated at the cake',
    'we went the point.',
  ]);
  const calls = callsFrom(said, ctx);
  // "shot blasting Woodward" (really "shot by Austin Woodward"): Woodward did the shooting, so never "Woodward out".
  assert.deepEqual(calls[1].cmds, []);
  assert.match(calls[1].why ?? '', /Who is out/);
  assert.deepEqual(calls[2].cmds.map((c) => c.kind), ['phase', 'out']);
  assert.ok(calls[3].why, '"we went the point" is not understood, so it stays plain text');
});

test('two players on the same side of a call stays plain text', () => {
  assert.match(parseVoice('Alec Holland and Shane Howe out', ctx).why ?? '', /Two players/);
});

test('mirrored fields: "snake 1" is in the player’s own half, and a plain name with several asks which', () => {
  const c: Ctx = {
    ...ctx,
    players: [{ ...players[0], side: 'left' }, { ...players[4], side: 'right' }],
    places: [
      { name: 'snake 1', base: 'snake', side: 'left', x: 40, y: 10 },
      { name: 'snake 2', base: 'snake', side: 'left', x: 60, y: 10 },
      { name: 'snake 1', base: 'snake', side: 'right', x: 110, y: 10 },
      { name: 'snake 2', base: 'snake', side: 'right', x: 90, y: 10 },
      { name: 'cake', base: 'cake', side: 'mid', x: 75, y: 60 },
    ],
  };
  const a = parseVoice('Alec Holland to snake 1', c).cmds[0] as { to: { x: number } };
  const b = parseVoice('Zach Moran to snake 1', c).cmds[0] as { to: { x: number } };
  assert.equal(a.to.x, 40);
  assert.equal(b.to.x, 110);
  assert.match(parseVoice('Alec Holland to the snake', c).why ?? '', /Which snake/);
  assert.deepEqual(kinds('Zach Moran to the cake', c), ['move']);
});

test('a player named like a bunker ("Practice Snake") is only found by full name', () => {
  const c: Ctx = { ...ctx, players: [...players, P('B', 'b9', '2', 'Practice Snake')] };
  const call = parseVoice('Off the break, Alec Holland ran to the snake', c);
  assert.deepEqual(call.cmds.map((x) => x.kind), ['phase', 'move']);
  assert.equal((call.cmds[1] as { who: VoicePlayer }).who.name, 'Alec Holland');
});

test('a part of the point alone is fine; with words it didn’t catch, it stays plain text', () => {
  assert.deepEqual(kinds('Mid game.'), ['phase']);
  assert.match(parseVoice('mid game, we went the point', ctx).why ?? '', /Didn’t catch/);
});

test('"Ben Challenger, the Snake one." is one call, and the 1 is the snake’s, not player number 1', () => {
  const c: Ctx = { ...ctx, players: [...players, P('B', 'b9', '1', 'Practice Snake')] };
  assert.deepEqual(splitCalls('Ben Challenger, the Snake one.', c), ['Ben Challenger, the Snake one.']);
  const [call] = callsFrom('Ben Challenger, the Snake one.', c);
  assert.equal((call.cmds[0] as { who: VoicePlayer }).who.name, 'Ben Challenger');
  // "number 1" still means the player.
  assert.equal((parseVoice('Number 1 to the cake', c).cmds[0] as { who: VoicePlayer }).who.name, 'Practice Snake');
});

test('an out with no name never joins a call that already says what someone did', () => {
  const said = 'Shane Howe took the Dorito, numbered well from leverage but shot Boston Nobody on the break';
  const calls = callsFrom(said, ctx);
  assert.deepEqual(calls.map((c) => c.cmds.map((x) => x.kind).join('+') || 'text'), ['move', 'text']);
});

test('"Point 3, ..." leads into the call after it', () => {
  assert.deepEqual(splitCalls('Point 3, Alec Holland wasn’t out.', ctx), ['Point 3, Alec Holland wasn’t out.']);
});

test('"Actually, X went to snake 2, not snake 1." stays one correction', () => {
  const c: Ctx = { ...ctx, places: [{ name: 'snake 1', base: 'snake', x: 40, y: 10 }, { name: 'snake 2', base: 'snake', x: 60, y: 10 }] };
  const said = 'Actually, Ben Challenger went to snake 2, not snake 1. Their snake player was slow off the break.';
  assert.deepEqual(splitCalls(said, c), ['Actually, Ben Challenger went to snake 2, not snake 1.', 'Their snake player was slow off the break.']);
  const [fix, note] = callsFrom(said, c);
  const m = fix.cmds[0] as { kind: string; to: { name: string }; fix?: boolean };
  assert.equal(m.kind, 'move');
  assert.equal(m.to.name, 'snake 2');
  assert.equal(m.fix, true);
  assert.equal(note.named, false);
});

test('"Point 1." as its own sentence leads into the next one', () => {
  assert.deepEqual(splitCalls('Point 1. Seattle lost the point. They like the snake side.', ctx), ['Point 1, Seattle lost the point.', 'They like the snake side.']);
  assert.deepEqual(splitCalls('Mid game.', ctx), ['Mid game']);
  // Even when a player wears number 1.
  const c: Ctx = { ...ctx, players: [...players, P('B', 'b9', '1', 'Practice Snake')] };
  assert.deepEqual(splitCalls('Point 1. Seattle lost the point.', c), ['Point 1, Seattle lost the point.']);
});

const halves: Ctx['places'] = [
  { name: 'dorito 2', base: 'dorito', side: 'left', x: 50, y: 14 },
  { name: 'dorito 2', base: 'dorito', side: 'right', x: 100, y: 14 },
  { name: 'snake 1', base: 'snake', side: 'left', x: 30, y: 99 },
  { name: 'snake 1', base: 'snake', side: 'right', x: 120, y: 99 },
  { name: 'dorito brick', base: 'dorito brick', side: 'mid', x: 75, y: 40 },
];
const sided = players.map((p) => ({ ...p, side: p.team === 'A' ? ('left' as const) : ('right' as const) }));
const pro: Ctx = { players: sided, places: halves, teamNames: { A: 'San Diego Dynasty', B: 'Los Angeles Collision' } };
const ours: Ctx = { ...pro, teamNames: ctx.teamNames, us: 'A' };
const went = (t: string, c: Ctx) => {
  const call = parseVoice(t, c);
  const m = call.cmds.find((x) => x.kind === 'move') as { to: { x: number }; half?: string } | undefined;
  return m ? `${m.to.x}${m.half ?? ''}` : call.why;
};

test('"their Dorito 2" is on the other team’s half, not the player’s own', () => {
  assert.equal(went('Holland to dorito 2', pro), '50');
  assert.equal(went('Holland to their dorito 2', pro), '100B');
  assert.equal(went('Holland to there dorito 2', pro), '100B');
  assert.equal(went('Baskin to their dorito two', pro), '50A');
  assert.equal(went('Holland to Collision’s dorito 2', pro), '100B');
  assert.equal(went('Holland all the way to the Collision dorito 2', pro), '100B');
  assert.equal(went('Holland to Dynasty’s dorito 2', pro), '50');
  assert.equal(went('Holland to his own dorito 2', pro), '50');
  assert.equal(went('Holland to their dorito brick', pro), '75');
  assert.equal(went('Holland went to their dorito 2, not dorito 2', pro), '100B');
});

test('with the Uprising playing, "our" is ours, and an opponent at "their Dorito 2" is asked, never guessed', () => {
  assert.equal(went('Holland to their dorito 2', ours), '100B');
  assert.equal(went('Baskin to our dorito 2', ours), '50A');
  assert.equal(went('Baskin to dorito 2', ours), '100');
  assert.match(went('Baskin to their dorito 2', ours) as string, /Whose dorito 2/);
  // "from Seattle" says who, not where.
  assert.equal(went('Number 12 from Seattle dorito 2', ours), '50');
  assert.equal(went('Number 12 from Leverage to dorito 2', ours), '100');
});

test('a name nearly heard is offered as a suggestion, with what was heard', () => {
  const list = [P('A', 'c1', '', 'Gilbert Sakaguchi'), P('A', 'c2', '', 'Nicholas Leival'), P('B', 'c3', '', 'Pavel Karsliev'), P('B', 'c4', '', 'Cody Chong')];
  const c: Ctx = { ...ctx, players: list };
  const who = (t: string) => {
    const call = parseVoice(t, c);
    const x = call.cmds[0] as { who?: VoicePlayer; by?: VoicePlayer } | undefined;
    return [x?.who?.name, x?.by?.name, call.near?.join()];
  };
  assert.deepEqual(who('Takaguchi out.'), ['Gilbert Sakaguchi', undefined, 'takaguchi']);
  assert.deepEqual(who('Leavele to the cake.'), ['Nicholas Leival', undefined, 'leavele']);
  assert.deepEqual(who('Penalty on Parsleev.'), ['Pavel Karsliev', undefined, 'parsleev']);
  assert.deepEqual(who('Shot by Akaguchi'), [undefined, 'Gilbert Sakaguchi', 'akaguchi']);
  assert.deepEqual(who('Chong out, shot by Akaguchi.'.replace(',', '')), ['Cody Chong', undefined, undefined]);
  assert.deepEqual(who('Point 1, Takaguchi out.'), ['Gilbert Sakaguchi', undefined, 'takaguchi']);
  assert.deepEqual(who('Sakaguchi out.'), ['Gilbert Sakaguchi', undefined, undefined]);
  assert.deepEqual(splitCalls('Takaguchi to the cake and Chong out', c), ['Takaguchi to the cake', 'Chong out']);
});

test('ordinary words, or a name that could be two players, are never turned into a player', () => {
  for (const t of ['Evil to the cake', 'Somebody out', 'Their guy out', 'The ref is out', 'War into the cake', 'Snake player out', 'Leverage out']) assert.deepEqual(parseVoice(t, ctx).cmds, [], t);
  assert.deepEqual(parseVoice('Morann out', ctx).cmds, [], 'two Morans');
});

test('a pause after "shot by" doesn’t lose who did it', () => {
  const c = splitCalls('Travis Baskin out shot by, Austin Woodward.', ctx);
  assert.deepEqual(c, ['Travis Baskin out shot by Austin Woodward.']);
});

test('"Moran’s out" is Moran, and a player named after the bunker didn’t go there', () => {
  const c = parseVoice('Challenger’s going to snake 1', ctx).cmds[0] as { kind: string; who: VoicePlayer };
  assert.equal(c.kind + c.who.name, 'moveBen Challenger');
  assert.equal((parseVoice('Baskin’s out', ctx).cmds[0] as { who: VoicePlayer }).who.name, 'Travis Baskin');
  assert.match(parseVoice('A guy in snake 1 watching Challenger', ctx).why ?? '', /Who went to snake 1/);
  const two: Ctx = { ...ctx, players: [P('A', 'r1', '', 'Al Robert'), P('A', 'r2', '', 'Nate Roberts')] };
  assert.equal((parseVoice('Roberts out', two).cmds[0] as { who: VoicePlayer }).who.name, 'Nate Roberts');
});

test('"their" only changes its own bunker, and what they shot at is not where they went', () => {
  for (const t of ['shooting their', 'laning their', 'looking at their', 'to shoot at their', 'facing Collision’s', 'across from their', 'shooting on Collision']) assert.equal(went(`Holland to dorito 2 ${t} snake 1`, pro), '50', t);
  assert.equal(went('Holland moved from dorito 2 to their snake 1', pro), '120B');
  assert.equal(went('Holland from their snake 1 to dorito 2', pro), '50');
  assert.match(went('Holland to dorito 2 on Collision snake 1', pro) as string, /Two bunkers/);
  assert.match(went('Holland shooting their snake 1', pro) as string, /where they went/);
});

test('an unsure shooter doesn’t take the out with it', () => {
  assert.deepEqual(splitCalls('Holland got shot by Baskan', ctx), ['Holland got shot', 'shot by Baskan']);
  assert.deepEqual(splitCalls('Holland got shot by Baskin', ctx), ['Holland got shot by Baskin']);
  const c = parseVoice('Holland got shot by Baskan', ctx);
  assert.deepEqual([c.cmds.length, c.near, (c.cmds[0] as { by?: VoicePlayer }).by], [1, undefined, undefined]);
});

test('a name with an apostrophe is that player', () => {
  const c = parseVoice('D’Acquisto out', { ...ctx, players: [P('A', 'd', '', "Alex D'Acquisto")] });
  assert.deepEqual(splitCalls('D’Acquisto, snake 1', { ...ctx, players: [P('A', 'd', '', "Alex D'Acquisto")] }), ['D’Acquisto, snake 1']);
  assert.deepEqual([c.cmds[0]?.kind, c.near], ['out', undefined]);
});

test('"from" is where they left, unless they are shooting from it', () => {
  const to = (t: string) => {
    const c = parseVoice(t, ctx);
    return c.why ?? (c.cmds[0] as { to: { name: string } }).to.name;
  };
  assert.equal(to('Challenger runs from snake 1 to the dorito'), 'dorito');
  assert.equal(to('Challenger runs to the dorito from snake 1'), 'dorito');
  assert.equal(to('Challenger left from snake 1'), 'Didn’t catch where they went');
  assert.equal(to('Challenger shooting from snake 1'), 'snake 1');
});
