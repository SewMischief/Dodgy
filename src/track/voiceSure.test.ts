// Scout never records something that wasn't said to have happened (Goldy's rule): a call that's negated, unsure, about
// someone else, or taken back stays words. Everything here is what would be saved with the switches left as they come up.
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

type Row = { status: string; label: string; why?: string; near?: string[]; maybe?: string; needs?: number };
type Event = { kind: string; player: string; x: number; fact?: string; level?: string; by?: { player: string } };
let rowsOf: (text: string, who?: string, events?: unknown[]) => { lines: string[]; rows: Row[] };
/** What's saved when the person just taps Add: "holland out", "moran out<holland", "holland to snake 1", "won A". */
let saved: (text: string, who?: string, events?: unknown[]) => string;
/** What's saved with these lines left on. */
let ticked: (lines: string[]) => string;
before(async () => {
  const { planCalls, startsOn } = await import('./voicePlan.ts');
  const { parseLines, splitCalls } = await import('./voice.ts');
  const P = (team: 'A' | 'B', player: string, number: string, name: string) => ({ team, player, number, name, alive: true, side: team === 'A' ? ('left' as const) : ('right' as const) });
  // Numbers 1 and 2 are on the field, so "one of them" and "two guys" have someone to be mistaken for.
  const players = [P('A', 'holland', '7', 'Alec Holland'), P('A', 'howe', '12', 'Shane Howe'), P('B', 'moran', '1', 'Zach Moran'), P('B', 'baskin', '2', 'Travis Baskin'), P('B', 'grey', '31', 'Noel "Big Cat" Grey-Webb')];
  const place = (name: string, x: number, y: number) => ['left', 'right'].map((side) => ({ name, base: name.replace(/ \d$/, ''), side: side as 'left' | 'right', x: side === 'left' ? x : 150 - x, y }));
  const places = [...place('snake 1', 30, 100), ...place('snake 2', 45, 100), ...place('dorito 1', 25, 20), ...place('temple', 20, 60), ...place('temple 1', 40, 60), ...place('home', 12, 50), ...place('can', 35, 40), ...place('wall', 60, 90)];
  const ctx = { players, places, teamNames: { A: 'Seattle Uprising', B: 'New Jersey Heat' }, us: 'A' as const };
  const plan = (lines: string[], who?: string, events: unknown[] = [], ticked = false) => {
    let n = 0;
    const p = { id: 'p', sideA: 'left', lineupA: ['holland', 'howe'], lineupB: ['moran', 'baskin', 'grey'], beats: [1, 0, 0], started: true, done: false, events } as never;
    return planCalls(p, parseLines(lines, { ...ctx, who: players.find((x) => x.player === who) }), { phase: 0, beat: 1 }, { pname: (_k, id) => id, teamName: (k) => k, newId: () => 'e' + n++, ticked });
  };
  rowsOf = (text, who, events) => {
    const lines = splitCalls(text, ctx);
    return { lines, rows: plan(lines, who, events).rows };
  };
  saved = (text, who, events) => {
    const { lines, rows } = rowsOf(text, who, events);
    const on = (i: number): boolean => startsOn(rows[i]) && (rows[i].needs === undefined || on(rows[i].needs!));
    return show(plan(lines.filter((_, i) => on(i)), who, events, true));
  };
  ticked = (lines) => show(plan(lines, undefined, [], true));
  const show = (p: ReturnType<typeof plan>) => {
    const at = (e: Event) => places.find((q) => Math.abs(q.x + (q.side === 'left' ? -3 : 3) - e.x) < 0.1)?.name;
    const got = (p.events as unknown as Event[]).map((e) => (e.kind === 'out' ? `${e.player} out${e.by ? '<' + e.by.player : ''}` : e.kind === 'move' ? `${e.player} to ${at(e)}` : e.kind === 'penalty' ? `${e.level} on ${e.player}` : `${e.player} ${e.fact}`));
    return [...got, ...(p.winner ? ['won ' + p.winner] : [])].join(', ');
  };
});
const none = (list: string[], who?: string) => list.forEach((t) => assert.equal(saved(t, who), '', `${who ? `(${who} picked) ` : ''}${t}`));
const each = (want: string, list: string[], who?: string) => list.forEach((t) => assert.equal(saved(t, who), want, `${who ? `(${who} picked) ` : ''}${t}`));
/** Offered, but off until the person turns it on. */
const offered = (list: string[]) =>
  list.forEach((t) => {
    assert.equal(saved(t), '', t);
    assert.ok(rowsOf(t).rows.some((r) => r.status === 'add' && r.maybe), `${t}: offered`);
  });

test('plain calls still go in', () => {
  each('holland to snake 1', [
    'Holland to snake one.', 'Holland runs to snake 1 off the break', 'Holland bumps up to snake 1', 'Holland slides into snake 1', 'Holland is in snake 1', 'Holland dives into snake 1', 'Holland crawls up to snake 1', 'Holland gets to snake 1',
    'Holland makes it to snake 1', 'Holland made it to snake 1', 'Holland takes snake 1', 'Holland took snake 1', 'Holland goes wide to snake 1', 'Holland quickly gets into snake 1', 'Then Holland went to snake 1', 'Holland finally made it to snake 1',
    'Holland just got to snake 1', 'Holland is now in snake 1', 'Holland is going to snake 1', 'Holland hits snake 1', 'Holland barely made it to snake 1', 'We’ve got Holland in snake 1', 'Holland back to snake 1', 'Holland drops back to snake 1',
    'Holland, snake 1', 'Holland snake 1', 'Holland to snake 1 and stays there', 'Holland to snake 1 in a hurry', 'Holland from dorito 1 to snake 1', 'Holland shooting from snake 1', 'No, Holland to snake 1', 'Okay so Holland to snake 1', 'This point Holland went to snake 1', 'On this point, Holland to snake 1',
    'Holland makes the bump to snake 1', 'Holland made a big move to snake 1', 'Holland with a nice bump into snake 1', 'Holland bounces out to snake 1', 'Holland is set in snake 1', 'Holland digs into snake 1', 'Holland is the first one into snake 1',
  ]);
  each('holland out', [
    'Holland out.', 'Holland is out', 'Holland got shot', 'Holland gets hit', 'Holland got hit in snake 2', 'Holland is out at dorito 1', 'Holland eliminated', 'Holland is dead in snake 1', 'Holland got shot off the break', 'Holland is out early',
    'Holland gets shot running to snake 1', 'Holland get shot', 'Holland was hit on the run', 'Holland just got shot', 'Holland is already out', 'Holland shot on the break', 'Holland hit', 'Holland gone', 'Holland is out of the game', 'Holland got shot in the pack',
    'Holland got shot trying to get to snake 2', 'Holland was the first one out', 'Then Holland gets clipped', 'Holland on the snake side is out', 'Holland dies in snake 1', 'Holland got shot because he went too early', 'Holland got shot at snake 1', 'Holland got shot at the start',
  ]);
  each('moran out<holland', ['Moran out by Holland', 'Moran is out, hit by Holland', 'Moran got shot by Holland', 'Moran is out, shot by Holland', 'Moran shot by Holland in the snake']);
  each('minor on holland', ['Penalty on Holland', 'Holland gets a penalty', 'Flag on Holland', 'Holland got a minor penalty', 'Penalty on Holland for playing on']);
  each('won A', ['We won the point', 'We won', 'They lost the point', 'Uprising won the point', 'They lost', 'We take the point', 'We won that one']);
  each('won B', ['They won the point', 'They took the point from us', 'We lost', 'We lost because we were slow']);
});

test('the player who’s picked gets a call only when it’s plainly about them', () => {
  each('holland out', ['Out', 'Out at dorito 1', 'Got shot', 'He got shot', 'He is out', 'She’s out', 'Hit in snake 1', 'Got shot in the pack', 'Just got shot', 'Get shot', 'Off the break, out'], 'holland');
  each('holland to snake 1', ['To snake 1', 'Snake 1', 'In snake 1', 'Bumps to snake 1', 'He moves up to snake 1', 'Now in snake 1'], 'holland');
  each('minor on holland', ['Penalty', 'He got a penalty'], 'holland');
  none(
    [
      'Nobody got shot', 'Nobody is out', 'No one is out yet', 'Nobody out on the break', 'Time out', 'Time out Uprising', 'Watch out', 'Nice shot', 'Good shot out of the snake', 'They are all out of paint', 'Somebody got shot', 'Snake guy out',
      'Their snake guy is out', 'Woodward out', 'Woodward got shot', 'Their guy got shot', 'The guy in snake 1 is out', 'Snake 1 is out', 'It bounced', 'You’re out', 'I’m out', 'I got shot', 'He was not out', 'Not out', 'He never got shot',
      'Nobody to snake 1', 'Their guy is in snake 1', 'They have snake 1', 'We need snake 1', 'He never made it to snake 1', 'He didn’t make snake 1', 'Woodward to snake 1', 'Go to snake 1', 'Get in snake 1',
      'No penalty', 'Ref called a penalty on their guy', 'There is a penalty on somebody', 'They are shooting soup', 'Nobody ran the wire',
    ],
    'holland',
  );
});

test('“he was not out” about the picked player offers to take the saved out back, and never adds one', () => {
  const out = [{ id: 'x', kind: 'out', phase: 0, beat: 1, team: 'A', player: 'holland', x: 5, y: 50 }];
  for (const t of ['He was not out', 'Not out', 'No, he was not out']) assert.equal(rowsOf(t, 'holland', out).rows[0].status, 'fix', t);
});

test('once a call names someone, the ones after it are never given to the picked player', () => {
  assert.equal(saved('Moran to snake 2, out', 'holland'), 'moran to snake 2');
  assert.equal(saved('Moran to snake 2. Got shot.', 'holland'), 'moran to snake 2');
  assert.equal(saved('Out. Moran to snake 2.', 'holland'), 'holland out, moran to snake 2');
});

test('a run that didn’t happen, or only might, is never saved', () => {
  none([
    'Holland didn’t get to snake 1', 'Holland did not get to snake 1', 'Holland never made it to snake 1', 'Holland couldn’t get to snake 1', 'Holland can’t get to snake 1', 'Holland won’t go to snake 1', 'Holland wasn’t in snake 1', 'Holland isn’t in snake 1',
    'Holland is not going to snake 1', 'Holland failed to get to snake 1', 'Holland is unable to get to snake 1', 'Holland doesn’t make snake 1', 'Holland got stopped short of snake 1', 'Holland almost got to snake 1', 'Holland almost to snake 1', 'Holland nearly made snake 1',
    'Holland tries to get to snake 1', 'Holland is trying for snake 1', 'Holland tried snake 1', 'Holland wants to go to snake 1', 'Holland wants snake 1', 'Holland needs to get to snake 1', 'Holland should go to snake 1', 'Holland could go to snake 1', 'Holland might go to snake 1',
    'Holland would go to snake 1', 'Holland will go to snake 1', 'Holland is going to go to snake 1', 'Holland is gonna go to snake 1', 'Holland is about to go to snake 1', 'Holland is supposed to go to snake 1', 'Holland fakes to snake 1', 'Holland faked to snake 1',
    'Holland is on his way to snake 1', 'Holland is headed for snake 1', 'Holland runs toward snake 1', 'Holland to snake 1 next time', 'Next point Holland to snake 1', 'Holland, snake 1, next point', 'Last point Holland went to snake 1', 'Holland always goes to snake 1', 'Holland usually goes to snake 1',
    'Holland to snake 1 but he didn’t make it', 'Holland to snake 1 would be good', 'Holland to snake 1, I think', 'Holland to snake 1, maybe', 'Maybe Holland to snake 1', 'I think Holland is in snake 1', 'If Holland gets to snake 1 we win', 'Is Holland in snake 1', 'Holland to snake 1?',
    'Did Holland get to snake 1?', 'Everyone but Holland is in snake 1', 'The guy next to Holland is in snake 1',
    // What they play, or being told to, isn't having gone.
    'Holland is our snake 1', 'Holland is their second snake 1', 'Until Holland gets to snake 1 we wait', 'Holland, go to snake 1', 'Go Holland, snake 1, go',
  ]);
  offered(['Holland is the snake 1', 'Holland, move up to snake 1', 'Holland, run to snake 1']);
});

test('leaving a bunker, passing it, or shooting at it isn’t going to it', () => {
  none([
    'Holland left snake 1', 'Holland leaves snake 1', 'Holland gave up snake 1', 'Holland gives up snake 1', 'Holland falls back from snake 1', 'Holland backs out of snake 1', 'Holland bails out of snake 1', 'Holland is out of snake 1', 'Holland loses snake 1',
    'Holland ran past snake 1', 'Holland is near snake 1', 'Holland is next to snake 1', 'Holland is short of snake 1', 'Holland turned around before snake 1', 'Holland shooting snake 1', 'Holland shoots at snake 1', 'Holland has the shot on snake 1', 'Holland took a shot at snake 1', 'Holland watching snake 1', 'Holland looks to snake 1',
    'Holland is holding the snake 1 lane', 'Holland is on the snake 1 lane', 'Holland is on the snake 1 guy', 'Holland has the snake 1 player',
  ]);
  each('holland to snake 2', ['Holland left snake 1 to snake 2', 'Holland goes past snake 1 to snake 2', 'Holland went to snake 2, not snake 1', 'Holland went to snake 2 instead of snake 1', 'Holland is in snake 2 next to snake 1', 'Holland gets out to snake 2', 'Holland slides out to snake 2']);
  each('holland to snake 1', ['Holland went left to snake 1', 'Holland hit his spot at snake 1']);
  // One name that's part of the other: "temple 1, at the temple" is one bunker, "the temple, not temple 1" is two.
  each('holland to temple', ['Holland went to the temple, not temple 1', 'Holland to the temple shooting temple 1']);
  each('holland to temple 1', ['Holland to temple 1, at the temple', 'Holland went to temple 1, not the temple']);
});

test('“out”, “hit”, “shot”, and “dead” in other sayings put no one out', () => {
  none([
    'Holland is out of paint', 'Holland is out of air', 'Holland is out of position', 'Holland out of bounds', 'Holland is out of the box late', 'Holland came out of the box slow', 'Holland came out slow', 'Holland is coming out hot', 'Holland ran out', 'Holland, out of the break, snake',
    'Holland is out wide', 'Holland is way out wide', 'Holland is out there alone', 'Holland is out in front', 'Holland reached out', 'Holland is reaching out to the corner', 'Watch out for Holland', 'Look out for Holland',
    'Holland hit his spot', 'Holland hit the snake', 'Holland hit the corner', 'Holland hit a slide', 'Holland took a hit check', 'Holland got lucky, no hit', 'Holland checked his hit',
    'Holland took a shot', 'Holland took a shot at the snake', 'Nice shot, Holland', 'Great shot by Holland', 'Holland is a dead shot', 'Holland is shot up on paint', 'Holland shot the snake', 'Holland shot a lane', 'Holland has a shot', 'Holland is getting shot at', 'Holland was shot at the whole way', 'Holland got shot at all day',
    'Holland shot at snake 1', 'Holland is dead on his spot', 'Holland dead center', 'Holland is gone to the corner', 'Holland got a ball out of his gun', 'Holland bounced one off his pack', 'Paint bounced off Holland', 'Holland hit but it did not break', 'Holland got hit but it bounced',
    'Holland got him out', 'Holland got a guy out', 'Holland gets nobody out', 'Holland helped out', 'Holland got hit by the ref for a check',
  ]);
  // Paint that hits may bounce, so this one is asked about.
  offered(['Holland bounced', 'Holland got bounced']);
  // Where, or out?
  offered(['Holland is out on the wire', 'Holland got out', 'Holland went out']);
});

test('an out that didn’t happen, or nobody is sure of, is never saved', () => {
  none([
    'Holland was not out', 'Holland wasn’t out', 'Holland is not hit', 'Holland never got shot', 'Holland isn’t out', 'Holland didn’t get shot', 'Holland is still in', 'Holland should be out', 'Holland should have been out', 'Holland could be out', 'Holland might be out',
    'Holland is probably out', 'Holland out, probably', 'Holland is almost out', 'Holland almost got shot', 'Holland was close to getting shot', 'Holland is about to get shot', 'Holland is going to get shot', 'Holland will get shot', 'Holland can’t get hit', 'I think Holland is out',
    'Holland got shot, I think', 'Holland out, not sure', 'Holland thought he was hit', 'Holland looks like he is out', 'Looks like Holland is out', 'Holland seems out', 'Hopefully Holland is out', 'If Holland gets shot we lose', 'Unless Holland is out', 'Was Holland out', 'Was Holland out?',
    'Is Holland out', 'Did Holland get shot', 'Holland out?', 'Holland is out, why?', 'Has Holland been shot', 'They are going to shoot Holland out', 'Holland always gets shot', 'Holland gets shot every time', 'Last point Holland was out', 'Holland was out last point', 'Holland got shot in warmups', 'Everybody but Holland is out',
    'Everyone is out except Holland', 'All of them but Holland are out', 'The guy next to Holland is out', 'Ref says Holland is not out', 'Until Holland is out keep shooting', 'Hold snake 1 until Holland gets shot',
  ]);
});

test('where one part didn’t happen, the part that did still goes in', () => {
  each('holland out', ['Holland held snake 2 until he got shot', 'Holland tried for snake 2 but got shot', 'Holland almost made it to snake 2 but got shot', 'Holland didn’t get to snake 1 because he got shot', 'Holland trying to get to snake 2 gets shot']);
  each('holland to snake 1', ['Holland to snake 1 but he can’t shoot']);
});

test('taking a call back takes it back', () => {
  none([
    'Holland is out. No wait, he was not out.', 'Holland out, no wait, he was not out', 'Holland out, no he is still in', 'Holland out no wait he was not out', 'Holland out, scratch that', 'Holland out, never mind', 'Holland out, my bad', 'Holland out, sorry', 'Holland out, actually no',
    'Holland is out. Wait, no he isn’t.', 'Holland out, wait no, he is still in', 'Holland out, undo that', 'Holland out. He was not out.', 'Holland out. Actually it was Woodward.', 'Holland got shot, no way, he is still in', 'Holland to snake 1, scratch that', 'Holland to snake 1, no',
    'Penalty on Holland, no they waved it off', 'Penalty on Holland but they waved it off', 'Ref threw a flag on Holland but took it back', 'We won the point, no wait', 'Moran out, shot by Holland, no wait, he’s still in', 'Holland out, or was it Howe', 'Holland got called out, then the ref put him back in', 'Holland out. He’s back in.',
  ]);
  each('holland to snake 2', ['Holland to snake 1, no, snake 2', 'Holland to snake 1. Sorry, snake 2', 'Holland to snake 1, I mean snake 2', 'Holland to snake 1 I mean snake 2', 'Holland to snake 1, wait, snake 2', 'Holland to snake 1, make that snake 2', 'Holland to snake 1, no, to snake 2']);
  each('howe out', ['Holland out, sorry, Howe out', 'Holland out, no, Howe is out', 'Holland out, wait, Howe out', 'Holland out. My bad. Howe out.', 'Holland out sorry Howe out']);
  each('won B', ['We won the point, no wait, we lost the point']);
  each('holland to snake 1, howe out', ['Holland to snake 1, wait, Howe out', 'Holland to snake 1, oh, Howe is out']);
  each('holland to dorito 1', ['Howe to snake 1, no, Holland to dorito 1']);
  // Only the call right before it: the ones before that stand.
  assert.equal(saved('Howe to dorito 1, Holland out, scratch that'), 'howe to dorito 1');
  assert.equal(saved('Out. No wait, he’s still in.', 'holland'), '');
  assert.equal(rowsOf('Holland out, scratch that').rows[0].why, 'You took it back');
  // Nothing before it in this talk: that's the Undo button's job.
  assert.equal(rowsOf('Scratch that').rows[0].why, 'Use the Undo button');
  // "No" is also just how people start.
  each('holland out', ['No, Holland is out', 'Holland out, no doubt']);
});

test('saying later in the same talk that it didn’t happen takes it back too', () => {
  assert.equal(saved('Holland is out. Howe to snake 1. Holland was not out.'), 'howe to snake 1');
  assert.equal(saved('Penalty on Holland. Howe to snake 1. No penalty on Holland.'), 'howe to snake 1');
  assert.equal(saved('Holland to snake 1. Actually Holland went to snake 2, not snake 1.'), 'holland to snake 2');
  // Turned on by hand, both go in: it's only the switch that starts off.
  assert.equal(ticked(['Holland to snake 1.', 'Actually Holland went to snake 2, not snake 1.']), 'holland to snake 1, holland to snake 2');
});

test('how many is never who', () => {
  none([
    'One of them got shot', 'One of them is out', 'One guy out on the snake side', 'Two guys out', 'Two players out', 'Two of them are out', 'They lost two on the break', 'No one is out', 'No one got shot on the break', 'No one to snake 1', 'That is one out', 'One more out', 'Only one out',
    'Last one out', 'The one in the snake is out', 'One guy to snake 1', 'Two guys went to snake 1', 'Got one out in the snake', 'They have two left, one is out', 'Both teams got two out', 'It is a two on one', 'Holland got one out',
  ]);
  each('holland out', ['Holland out with 12 seconds left', 'Holland out at 2 minutes', 'Holland out, 4 on 5', 'Holland out in 2 seconds']);
  // It could be either, so it's offered.
  offered(['One out', 'Two out', '2 out', 'Two to snake 1']);
  each('moran out', ['Number one out', 'Number 1 is out', 'Heat 1 out', '#1 out']);
  each('howe out', ['12 out', 'Twelve is out']);
});

test('only winning or losing the point decides who won it', () => {
  none([
    'They lost two on the snake side', 'We lost Holland early', 'We lost Holland', 'They won the snake', 'We won the break', 'They won the coin toss', 'They won most of the gunfights', 'We won the draw', 'They lost one early', 'If they win the point we are done', 'Did we win the point', 'Did we win the point?',
    'We didn’t win the point', 'We should have won the point', 'We almost won the point', 'They won the first point', 'They won the last point', 'We need to win the point', 'We won the point, I think',
  ]);
  each('won B', ['Heat won the point', 'New Jersey won the point']);
});

test('a penalty that didn’t stand isn’t saved, and a major is never saved as a minor', () => {
  none([
    'Holland almost got a penalty', 'Should be a penalty on Holland', 'Holland should get a penalty', 'They want a penalty on Holland', 'Holland might get a penalty', 'Holland didn’t get a penalty', 'No penalty on Holland', 'No flag on Holland', 'Was that a penalty on Holland', 'They are asking for a penalty on Holland',
    'Penalty on Holland got waved off', 'Holland drew a penalty', 'Penalty on the guy next to Holland', 'The penalty on Holland did not stand', 'The penalty on Holland didn’t count',
  ]);
  each('major on holland', ['Major penalty on Holland', 'Holland got a major penalty', 'Holland gets a major']);
});

test('saying where they already are isn’t another run', () => {
  const there = [{ id: 'm', kind: 'move', phase: 0, beat: 1, team: 'A', player: 'holland', x: 27, y: 100 }];
  for (const t of ['Holland is still in snake 1', 'Holland in snake 1', 'Holland in snake 1, shooting']) assert.deepEqual([saved(t, undefined, there), rowsOf(t, undefined, there).rows[0].status], ['', 'already'], t);
  assert.equal(saved('Holland to snake 1. Holland is still in snake 1.'), 'holland to snake 1');
  assert.equal(saved('Holland to snake 2', undefined, there), 'holland to snake 2');
});

test('the small things are held to the same rule', () => {
  none(['Holland almost ran the wire', 'Was Holland shooting soup?', 'Holland should pop the top', 'Holland tried to run the wire', 'I think Holland is shooting soup', 'Holland didn’t run the wire']);
  each('holland wire', ['Holland runs the wire', 'Then Holland ran the wire']);
  each('holland wire, holland out', ['Holland got shot running the wire', 'Holland is out running the wire']);
});

test('words it doesn’t know before what happened leave the call off, saying which', () => {
  offered(['Holland avoids snake 1', 'Holland yells to snake 1', 'Holland owns snake 1', 'When Holland got to snake 1', 'Holland hit snake 1', 'Holland is reaching out to snake 1', 'Holland goes down in snake 1']);
  // Heard for "dives into".
  offered(['Holland dies into snake 1']);
  assert.match(rowsOf('Holland dies into snake 1').rows[0].label, /to snake 1/);
  assert.match(rowsOf('Holland avoids snake 1').rows[0].maybe!, /avoids/);
  // After it, they're only detail.
  each('holland to snake 1', ['Holland to snake 1 like a rocket']);
});

test('a shot to take isn’t an out, or a run there', () => {
  none([
    'Holland has the snake 1 shot', 'Moran has the dorito 1 shot', 'Holland has got the snake 1 shot', 'Holland takes the snake 1 shot', 'Holland is taking the snake 1 shot', 'Holland took the snake 1 shot', 'Holland is on the snake 1 shot', 'Holland missed the snake 1 shot',
    'Holland dodged the snake 1 shot', 'Holland survived the snake 1 shot', 'Holland lined up the dorito 1 shot', 'Holland blocked the snake 1 shot', 'Holland hit the snake 1 shot', 'Holland is looking for the snake 1 shot', 'Holland got the snake 1 shot off', 'Holland shooting the snake 1 shot',
    'Holland with the snake 1 shot', 'Holland with the snake 1 hit', 'Holland has a snake 1 shot', 'Holland has their snake 1 shot', 'Holland has the home shot', 'Holland has the snake 1 shots', 'Howe takes the snake 1 shot, Holland the dorito 1 shot', 'Howe has the snake 1 shot and Holland has the dorito 1 shot',
    'Holland has the snake 1 to dorito 1 shot', 'Holland has the deep shot', 'Holland has the low shot', 'Holland has the left side shot', 'Holland took his last shot', 'Holland has the second shot', 'Holland got a quick shot off', 'Holland has snake 1 locked down', 'Holland has snake 1 covered',
    'Holland is battling snake 1', 'Holland is fighting snake 1', 'Holland has the snake 1 pinned', 'Holland called out the snake 1',
  ]);
  none(['Has the snake 1 shot', 'Takes the snake 1 shot', 'On the snake 1 shot'], 'holland');
  // It could be either, so it's offered.
  offered(['Holland in the snake 1 shot', 'Holland to the snake 1 shot', 'Holland has snake 1 shot', 'Holland on snake 1 shot', 'Holland missed snake 1 shot', 'I love Holland’s snake 1 shot', 'Holland took a hard hit']);
  each('holland out', ['Holland snake 1 shot', 'Holland to snake 1 shot', 'Holland in snake 1 shot', 'Holland got shot by the snake 1 shot', 'Holland to snake 1 shot on the way']);
  each('moran to snake 1', ['Holland has the dorito 1 shot. Moran to snake 1.', 'Holland fights into the dorito 1 shot. Moran battles to snake 1.']);
});

test('what comes after a call can take it back too', () => {
  none([
    // The ref had a look.
    'Holland got hit. Ref says he’s good.', 'Holland got hit, ref says clean', 'Holland got hit. Ref called him clean.', 'Holland out. The ref says he’s fine.', 'Holland got shot, but the ref said he is clean', 'Holland got hit. He’s clean.', 'Holland was called out by mistake', 'Holland was out but the ref brought him back',
    'Holland out. Ref says no.', 'Holland got hit but the ref missed it', 'Holland got shot but he wiped it and kept playing', 'Holland got hit. The ref checked him. He’s good.', 'Holland got hit. They checked him and he’s fine.',
    // The flag, or the point, didn't stand.
    'Penalty on Holland. Flag got picked up.', 'Penalty on Holland. The flag was waved off.', 'Penalty on Holland. They picked up the flag.', 'Holland’s penalty is over', 'Holland is back from his penalty', 'We won the point but it got replayed', 'We won the point. They are replaying it.', 'We won the point, no we didn’t',
    'Penalty on Holland. They called it off.', 'Penalty on Holland. Refs dropped it.', 'Penalty on Holland. No flag.', 'Penalty on Holland. There’s no flag.', 'Penalty on Holland. The refs changed their mind.', 'Holland is off his penalty', 'We won the point. It got overturned.', 'We won the point. They called it back.', 'We won the point. Actually they did.',
    // Not that one.
    'Holland got shot, wrong guy', 'Holland got shot. Wrong guy.', 'Holland got shot. Just kidding.', 'Holland to snake 1. Holland didn’t make it.', 'Holland to snake 1. He got turned back.',
    'Holland out. Not Holland.', 'Holland out. Not Holland, Howe.', 'Holland to snake 1. Not Holland.', 'Penalty on Holland. Not Holland.', 'Holland out. I’m kidding.', 'Holland out. I was wrong.', 'Holland out. I was wrong about that.', 'Holland to snake 1. He got sent back.', 'Holland to snake 1 but he stopped short',
    // Never really out.
    'Holland is far from out', 'Holland is far from dead', 'Holland is anything but out', 'Holland is dead tired', 'Holland calls snake 1 out', 'Holland is a long way from out',
  ]);
  offered(['Holland to snake 1 but he got pushed back', 'Holland to snake 1 but bailed', 'Holland started to snake 1 but bailed', 'Holland to snake 1. He got pushed back.', 'Holland’s side is out', 'Holland to snake 1 but he had to come back', 'Holland to snake 1 but he changed his mind']);
  each('holland to snake 1', ['Holland to snake 1. He’s good.', 'Holland to snake 1, then Howe bailed', 'Holland to snake 1, still alive', 'Holland to snake 1 and he is still in', 'Holland alive at snake 1']);
  each('holland to snake 1, howe out', ['Holland to snake 1. Howe out. Holland is still in.']);
  each('holland out, howe out', ['Holland out. Howe out. No way back for them.']);
  each('holland out', ['Holland got hit by a clean shot', 'Holland is out, good call by the ref', 'Holland out on a penalty', 'Holland got shot while he was in the box', 'Holland got shot when he was in the open', 'Holland is out, he is no longer in', 'Holland out. Good.', 'Holland out. Okay.']);
});

test('a correction goes to the call about the player it names, and the calls in between stay', () => {
  each('howe to snake 1', [
    'Holland out. Howe to snake 1. No Holland is still in', 'Holland out. Howe to snake 1. No, Holland’s still in.', 'Holland out, Howe to snake 1, no Holland is not out', 'Holland out. Howe to snake 1. Holland’s alive.', 'Holland to dorito 1. Howe to snake 1. Holland didn’t make it.',
    'Penalty on Holland. Howe to snake 1. Flag got picked up.', 'Penalty on Holland. Howe to snake 1. They waved the flag off.',
  ]);
  each('howe out, holland to snake 2', ['Holland to snake 1. Howe out. No, Holland went to snake 2.', 'Holland to snake 1. Howe out. No Holland went to snake 2.']);
  each('holland out', ['Holland out. No doubt.', 'No Holland is out']);
  none(['No one is out', 'No Holland in snake 1', 'No Holland out there']);
});

test('a word that’s only sometimes a bunker, a shot, or a run isn’t taken for one', () => {
  // "Can" is a bunker, and something to be able to do.
  none(['Holland can shoot snake 1 from there', 'Holland can see him', 'Holland can still win this', 'Holland can really shoot', 'Can he hold it', 'How can Holland do that', 'Holland is a wall', 'Holland’s a wall', 'Moran is a brick wall']);
  each('holland to can', ['Holland to the can', 'Holland can', 'Holland to can', 'Holland takes the can', 'Holland in the can shooting snake side', 'Holland can, shooting', 'Holland is in the can', 'Holland at the can still alive']);
  each('holland to can, howe to snake 1', ['Holland can and Howe snake 1', 'Holland can, Howe snake 1']);
  // Did he shoot, or get shot?
  offered(['Holland shot first', 'Holland shot right at him', 'Holland shot right past him', 'Holland shot just over his head', 'Holland shot out the gate', 'Holland shot with his left hand', 'Holland shot from the hip', 'Holland shot from his knees', 'Holland shot by himself', 'Holland shot in the air', 'Holland shot on the run', 'Holland hit first']);
  each('holland out', ['Holland shot off the break', 'Holland shot in the snake', 'Holland shot right away', 'Holland shot early', 'Holland shot running to snake 1', 'Holland hit on the run', 'Holland got shot first', 'Holland got shot on the run', 'Holland was hit first', 'Holland got shot by himself', 'Holland shot just now']);
  // Going after someone, or getting there?
  offered(['Holland’s making a move on snake 2', 'Holland has a run on snake 2']);
  each('holland to snake 2', ['Holland’s making a move to snake 2', 'Holland is on snake 2']);
  offered(['Holland is wrapping snake 1', 'Holland wraps the snake 1']);
  each('holland to snake 1', ['Holland wraps into snake 1', 'Holland is holding snake 1', 'Holland holds snake 1', 'Holland takes the snake 1']);
  none(['Holland holds the snake 1 in', 'Holland keeps the snake 1 down', 'Holland took out the snake 1', 'Holland takes out snake 1', 'Holland is dead in the water', 'Holland’s last penalty was a major']);
  none(['Holland got away with a penalty', 'Holland got away with that penalty', 'Holland to snake 1 then stops', 'Holland starts to run to snake 1 then stops', 'Holland starts to snake 1 and stops']);
  offered(['Holland to snake 1 then goes back', 'Holland to snake 1. Goes right back.']);
});

test('quotes, brackets, and dashes typed in a note are only punctuation', () => {
  each('holland out', ['Holland is “out”', 'Holland "out"', 'Holland (out)', 'Holland got “killed”', 'Holland out…', 'Holland — out', 'Holland is out/dead', '*Holland* out']);
  each('holland out<moran', ['Holland (shot by Moran)', '“Holland” got “shot” by “Moran”']);
  each('holland to snake 1', ['Holland @ snake 1', 'Holland → snake 1', 'Holland to “snake 1”', 'Holland [snake 1]']);
  // A nickname in quotes, and a name with a dash.
  each('grey to snake 1', ['Noel "Big Cat" Grey-Webb to snake 1', 'Noel “Big Cat” Grey-Webb to snake 1', 'Noel Big Cat Grey Webb to snake 1']);
  each('holland to snake 1', ['Holland with a big bump to snake 1']);
  for (const t of ['“Clipped”', 'Moran “clipped” Holland', 'Moran clipped…', '# # #', '&', '@', '"', '…']) assert.doesNotThrow(() => rowsOf(t), t);
});
