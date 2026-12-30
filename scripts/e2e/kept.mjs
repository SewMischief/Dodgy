// What stays with scouted games, on the built app (run after `npm run build`):
//   node scripts/e2e/kept.mjs [--shots=<folder>]
// A deleted team's games on the schedule go with it, and the question says so. Its scouted games stay, with everyone's
// name in them, on every screen that shows them. The same when a player or the whole tournament is deleted, and in logs
// sent after that: opened here or by a teammate, they put nobody back on a list. In the Archive, what's scouted after
// closing counts, and is in the file that's shared. Scout's own team page adds nobody twice, and asks before it removes a
// player.
import { readFileSync } from 'node:fs';
import { chromium, devices, openMode, openPage, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();

/** A made-up tournament: a schedule, and one game that two scouts logged. */
const addCup = () => {
  const team = (id, name, players, ours) => ({ id, name, ours, players: players.map((n, i) => ({ id: `${id}${i}`, number: String(i + 1), name: n })) });
  const us = team('us', 'Seattle Uprising', ['Al Ash', 'Bea Birch', 'Cy Cedar', 'Dee Dove', 'Ed Elm', 'Fay Fir'], true);
  const them = team('hor', 'Rivertown Hornets', ['Gil Grove', 'Hal Hazel', 'Ida Iris', 'Jo Juniper', 'Kay Kelp']);
  const bay = team('bay', 'Bay Nine', ['Lee Laurel', 'Mo Maple', 'Nat Nettle', 'Oz Oak', 'Pam Pine']);
  const g = (a, b, time, more) => ({ round: 'Prelims', a, b, day: 'Fri', time, field: 'Field 12', sa: 0, sb: 0, upcoming: true, ...more });
  const now = Date.now();
  const cup = {
    id: 'cup', name: 'Test Cup', division: 'Pro X-Ball', teams: [us, them, bay], createdAt: now, updatedAt: now,
    games: [g('us', 'hor', '10:45 AM'), g('hor', 'bay', '12:15 PM', { sa: 5, sb: 2, upcoming: undefined }), g('us', 'bay', '2:30 PM'), g('left', 'bay', '4:00 PM')],
  };
  const lineup = (t) => t.players.slice(0, 5).map((p) => p.id);
  const log = (id, more) => ({
    id, key: 'cup:us:hor:', tournamentId: 'cup', teamA: 'us', teamB: 'hor', pitA: 'left', timeoutsA: 0, timeoutsB: 0, createdAt: now, updatedAt: now, ...more,
    points: [{
      id: 'pt' + id, sideA: 'left', lineupA: lineup(us), lineupB: lineup(them), beats: [1, 0, 0], started: true, done: true, winner: 'A', began: now, ended: now + 60000,
      steps: Object.fromEntries([...lineup(us).map((p) => 'A:' + p), ...lineup(them).map((p) => 'B:' + p)].map((k) => [k, [null]])),
      events: [{ id: 'out' + id, kind: 'out', team: 'B', player: 'hor1', by: { team: 'A', player: 'us2' }, phase: 0, beat: 1, x: 100, y: 60, cause: 'Shot', t: 9000 }],
    }],
  });
  const next = { ...log('next'), key: 'cup:bay:us:', teamB: 'bay' };
  next.points = [{ ...next.points[0], id: 'first', lineupA: [], lineupB: [], started: false, done: false, winner: undefined, steps: {}, events: [], began: undefined, ended: undefined }];
  const notes = [{ id: 'note', kind: 'text', matchId: 'ann', pointId: 'ptann', phase: 0, beat: 1, at: now, text: 'Fast off the break' }];
  return { cup, logs: [log('ann', { staffName: 'Ann' }), log('bo', { staffName: 'Bo', imported: true }), next], notes };
};

/** A page on one device with the made-up tournament on it (or nothing yet), and what every job below needs. */
const on = async (device, { cup: has = true } = {}) => {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const page = await (await browser.newContext({ ...devices[device], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' })).newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
  const pic = (n) => shots && page.waitForTimeout(400).then(() => page.screenshot({ path: `${shots}/kept-${device.replace(/\W+/g, '-')}-${n.replace(/\W+/g, '-')}.png` }));
  /** Runs `body(db, put)` on everything saved, and gives back what it returns. */
  const store = (body, arg) => page.evaluate(([body, arg]) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const tx = o.result.transaction('keyval', 'readwrite');
      const st = tx.objectStore('keyval');
      const [keys, vals] = [st.getAllKeys(), st.getAll()];
      let out;
      vals.onsuccess = () => {
        const db = Object.fromEntries(keys.result.map((k, i) => [k, vals.result[i]]));
        out = new Function('return ' + body)()(db, (k, v) => st.put(v, k), arg);
      };
      tx.oncomplete = () => done(out);
    };
  }), [String(body), arg]);
  const open = async (place) => {
    await page.evaluate((p) => { localStorage.setItem('dodgy:place', JSON.stringify(p)); sessionStorage.setItem('dodgy:open', '1'); }, place);
    await page.reload();
    await page.waitForSelector('.app-page');
    await page.waitForTimeout(500);
  };
  const cup = () => store((db) => db['track:tournaments'].find((t) => t.id === 'cup'));
  /** What `look` gives once it's what's expected, or the last it gave when that takes too long. */
  const soon = async (look, ok) => {
    let got = await look();
    for (let i = 0; i < 40 && !ok(got); i++) {
      await page.waitForTimeout(200);
      got = await look();
    }
    return got;
  };
  const rosters = async (view) => {
    await page.evaluate((v) => { localStorage.setItem('dodgy:rosters:tour', 'cup'); localStorage.setItem('dodgy:rosters:view', v); }, view);
    await open({ name: 'rosters' });
    await page.locator('.ro-page').waitFor();
  };
  /** Yes to "Delete?". */
  const sure = async () => {
    await page.waitForTimeout(300);
    await page.locator('.sheet .btn.danger').last().click();
    await page.waitForTimeout(400);
  };
  /** Deletes a team, or one of its players, in Rosters. `asked` sees the question. */
  const remove = async (team, player, asked) => {
    await rosters('list');
    await page.locator('.ro-team', { hasText: team }).click();
    if (player) {
      const row = await soon(() => page.locator('.ro-pname').evaluateAll((all, name) => all.findIndex((i) => i.value === name), player), (i) => i >= 0);
      await page.locator('.ro-more').nth(row).click();
      await page.locator('.sheet .danger-text, .sheet .danger').filter({ hasText: /Delete|Remove/ }).first().click();
    } else await page.locator('.ro-panel .danger-text', { hasText: 'Delete' }).click();
    await asked?.();
    await sure();
    const there = (c) => c.teams.some((t) => t.name === team && (!player || t.players.some((p) => p.name === player)));
    return soon(cup, (c) => !there(c)).then((c) => !there(c) && c);
  };
  /** The file Stats makes of this device's own logs. `tourId`: none for all tournaments. */
  const logs = async (tourId) => {
    await open(track({ name: 'stats', tab: 'export', tourId }));
    if (!tourId) await page.getByLabel('Event', { exact: true }).selectOption('', { force: true });
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Share my match logs with the other staff' }).click()]);
    return readFileSync(await file.path(), 'utf8');
  };
  /** Opens such a file in Scout, and gives back what it says. */
  const bring = async (text) => {
    await open(track({ name: 'home' }));
    await page.locator('.home input[type=file]').setInputFiles({ name: 'logs.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await page.locator('.toast').waitFor();
    return page.locator('.toast').innerText();
  };
  /** Every word on the page, also in its pickers. */
  const said = () => page.evaluate(() => [document.body.innerText, ...[...document.querySelectorAll('select')].flatMap((s) => [...s.options].map((o) => o.text))].join('\n'));
  const track = (start) => ({ name: 'track', start, title: 'Scout' });
  const SCREENS = {
    'the match list': track({ name: 'tour', id: 'cup', tab: 'matches' }),
    'the game': track({ name: 'match', id: 'ann' }),
    Stats: track({ name: 'stats', tab: 'players', tourId: 'cup' }),
    'Stats for the season': track({ name: 'stats', tab: 'players' }),
    'the replay': track({ name: 'stats', matchId: 'ann' }),
    'the combined game': track({ name: 'combined', key: 'cup:us:hor:' }),
    'our team page': track({ name: 'team', team: 'seattle uprising' }),
  };
  /** Every screen that shows a scouted game still names everyone in it, and nobody is unknown. */
  const named = async (after, want) => {
    for (const [what, who] of Object.entries(want)) {
      if (SCREENS[what]) await open(SCREENS[what]);
      if (what === 'the game') {
        // Its menu names the team, and that team's list its players.
        await page.locator('.match-menu-btn').tap();
        await page.locator('.mm > details > summary').first().tap();
        await page.locator('.mm .fm-li', { hasText: `Wrong player: ${who[0]}` }).tap();
        await page.locator('.pk-name-row').first().waitFor();
      }
      if (/season/.test(what)) await page.getByLabel('Event', { exact: true }).selectOption('', { force: true });
      if (/^Stats/.test(what)) await page.locator('.filters select').nth(1).selectOption('', { force: true });
      if (what === 'Review') {
        await page.evaluate(() => localStorage.setItem('dodgy:review:tour', 'cup'));
        await open({ name: 'start' });
        await openMode(page, 'Review');
        await openPage(page, 'Games');
        await page.locator('.review-home').waitFor();
      }
      const all = who.slice(what === 'the game' ? 1 : 0);
      const text = await soon(said, (t) => all.every((n) => t.includes(n)));
      const lacks = all.filter((n) => !text.includes(n)).map((n) => 'no ' + n);
      // A season has World Cup 2026's games too, where who some players were isn't known.
      const odd = /season/.test(what) ? [] : text.match(/Unknown( team| player)?|\bvs? \?|\? vs? |#\?|A \?/g) ?? [];
      check(!lacks.length && !odd.length, `${after}: ${what} still names everyone (${[...lacks, ...odd].join(', ') || 'yes'})`);
      await pic(`${after}-${what}`);
    }
  };

  await page.goto(server.url);
  await page.waitForSelector('.start-modes');
  if (has) await store((db, put, { cup, logs, notes }) => {
    put('gamenotes:index', [...(db['gamenotes:index'] ?? []), ...notes]);
    put('track:tournaments', [...db['track:tournaments'], cup]);
    put('track:matches', [...(db['track:matches'] ?? []), ...logs.map(({ points: _, ...m }) => m)]);
    for (const m of logs) put('track:match:' + m.id, m);
  }, addCup());
  return { check, page, pic, store, open, soon, cup, rosters, sure, said, track, named, remove, logs, bring };
};

const JOBS = [
  // The schedule shows every box whole, and a team that isn't there is never another one.
  async ({ check, page, pic, soon, rosters }) => {
    await rosters('schedule');
    const rows = page.locator('.sc-game.edit');
    check((await soon(() => rows.count(), (n) => n === 4)) === 4, 'the schedule has its 4 games');
    const cut = await rows.evaluateAll((all) => {
      const pen = document.createElement('canvas').getContext('2d');
      return all.flatMap((r) => [...r.querySelectorAll('input, select')].flatMap((el) => {
        const s = getComputedStyle(el);
        pen.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const text = el.tagName === 'SELECT' ? el.selectedOptions[0].text : el.value || el.placeholder;
        // A picker's arrow takes room too.
        const need = pen.measureText(text).width + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) + (el.tagName === 'SELECT' ? 16 : 0);
        return need > el.getBoundingClientRect().width + 0.5 ? [`${el.getAttribute('aria-label')} "${text}" ${Math.round(el.getBoundingClientRect().width)} of ${Math.round(need)}`] : [];
      }));
    });
    check(!cut.length, `every box in the schedule shows all of it (${cut.slice(0, 4).join(', ') || 'yes'})`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.ro-page').scrollWidth <= innerWidth), 'and it fits the screen');
    const missing = await rows.last().locator('select[aria-label="Team"]').first().evaluate((el) => el.selectedOptions[0].text);
    check(missing === 'Unknown team', `a game whose team is gone says so (${missing})`);
    await pic('schedule');
  },
  // Deleting a team.
  async ({ check, page, pic, open, named, remove }) => {
    const left = await remove('Rivertown Hornets', '', async () => {
      const ask = await page.locator('.sheet').innerText();
      check(ask.includes('Its 2 games on the schedule go too, scores and all. Its scouted games stay in Stats.'), `the question says what goes and what stays ("${ask.replace(/\s+/g, ' ')}")`);
      await pic('ask');
    });
    check(left && left.teams.length === 2 && left.games.length === 2 && left.games.every((g) => g.a !== 'hor' && g.b !== 'hor'), 'the team and its games are gone');
    await named('no Hornets', {
      'the match list': ['Hornets'], 'the game': ['Rivertown Hornets', 'Gil Grove', 'Hal Hazel'], Stats: ['Rivertown Hornets', 'Hal Hazel', 'Kay Kelp'], 'the replay': ['Rivertown Hornets'],
      'the combined game': ['Rivertown Hornets', 'Hazel', 'Kelp'], 'our team page': ['Rivertown Hornets'], Review: ['Rivertown Hornets'],
    });
    // A note made in it, in the list of all notes.
    await open({ name: 'start' });
    await page.getByRole('button', { name: 'New note' }).click();
    await page.getByRole('button', { name: 'Notes ›' }).click();
    await page.getByRole('button', { name: 'All', exact: true }).click();
    const row = page.locator('.note-row', { hasText: 'Fast off the break' });
    await row.waitFor();
    check((await row.innerText()).includes('Seattle Uprising vs Rivertown Hornets'), `and a note made in it says which game (${(await row.innerText()).replace(/\s+/g, ' ')})`);
  },
  // Deleting a player.
  async ({ check, page, pic, open, soon, said, track, named, remove, store }) => {
    // Another game, still going: they were on in its first two points, and aren't in this one.
    await store((db, put) => {
      const m = db['track:match:ann'];
      const point = (id, us, more) => ({ ...m.points[0], id, lineupA: us.map((n) => 'us' + n), lineupB: [0, 1, 2, 3, 4].map((n) => 'bay' + n), steps: {}, events: [], ...more });
      const on = { ...m, id: 'on', key: 'cup:bay:us:2', teamB: 'bay', film: false, points: [point('on1', [0, 1, 2, 3, 4]), point('on2', [1, 2, 3, 4, 5]), point('on3', [0, 1, 3, 4, 5], { film: true, done: undefined, winner: undefined, ended: undefined })] };
      const { points: _, ...head } = on;
      put('track:match:on', on);
      put('track:matches', [...db['track:matches'], head]);
    });
    check(await remove('Seattle Uprising', 'Cy Cedar'), 'a player deleted in Rosters is off the roster');
    await named('no Cedar', { 'the game': ['Seattle Uprising', 'Cy Cedar'], Stats: ['Cy Cedar'], 'the combined game': ['Cedar'] });
    // Named where they played, and offered nowhere: not as who it really was, with an earlier five, or for the next point.
    await open(track({ name: 'match', id: 'on' }));
    await page.locator('.match-menu-btn').tap();
    await page.locator('.mm > details > summary').first().tap();
    await page.locator('.mm .fm-li', { hasText: 'Wrong player: Seattle Uprising' }).tap();
    const who = await page.locator('.pk-name-row select').evaluateAll((all) => all.flatMap((s) => [...s.options].map((o) => o.text)));
    check(who.some((x) => /Birch/.test(x)) && !who.some((x) => /Cedar/.test(x)), 'in a game that’s still going, a wrong player can’t become them');
    await page.locator('.pk-done').tap();
    await page.locator('.won-us:visible, .won-them:visible').first().tap();
    const fresh = page.getByRole('button', { name: 'Save, new players' });
    await fresh.waitFor();
    check(!(await page.locator('.nl-row').count()), 'no earlier five with them in it is offered');
    await fresh.tap();
    await page.locator('.team-col-name.pick-btn', { hasText: /Uprising/i }).tap();
    const next = await soon(() => page.locator('.pick-panel').innerText(), (t) => /Birch/.test(t));
    check(/Birch/.test(next) && !/Cedar/.test(next), 'and the next point doesn’t offer them');
    await pic('next point');
    await open(track({ name: 'match', id: 'next' }));
    await page.locator('.pick-hint, .pick-btn').first().tap();
    const offered = await soon(said, (t) => /Birch/.test(t));
    check(/Birch/.test(offered) && !/Cedar/.test(offered), 'and a new game doesn’t offer them');
    await pic('next game');
  },
  // Both, and then the logs: opened again here, and by a teammate who never had any of it.
  async ({ check, cup, remove, logs, bring }, device) => {
    await remove('Seattle Uprising', 'Cy Cedar');
    await remove('Rivertown Hornets');
    const [was, sent] = [await cup(), await logs('cup')];
    const [game, next] = ['ann', 'next'].map((id) => JSON.parse(sent).items.find((x) => x.match.id === id).tournament);
    const who = (teams = []) => teams.map((t) => `${t.name} ${t.players.map((p) => p.name).join(' ')}`).join(', ');
    check(![...game.teams, ...next.teams, ...(next.past ?? [])].some((t) => /Hornets|Cedar/.test(who([t]))), `a log’s rosters have nobody who was deleted (${who(game.teams)})`);
    check(/Hornets/.test(who(game.past)) && /Cedar/.test(who(game.past)), `it says who was, apart from them (${who(game.past)})`);
    const lists = (c) => who(c?.teams);
    const back = await bring(sent);
    check(lists(await cup()) === lists(was), `opened again here, nobody is back on a list ("${back}", ${lists(await cup())})`);
    const mate = await on(device, { cup: false });
    const said = await mate.bring(sent);
    check(/^Added 2 matches$/.test(said) && lists(await mate.cup()) === lists(was), `a teammate gets the games, and the rosters as they are now ("${said}", ${lists(await mate.cup())})`);
    await mate.named('a teammate’s, no Hornets or Cedar', { 'the match list': ['Hornets'], Stats: ['Rivertown Hornets', 'Hal Hazel', 'Cy Cedar'], 'the replay': ['Rivertown Hornets'] });
  },
  // Scout's own team page: a list pasted twice adds nobody twice, and a player isn't removed without a question.
  async ({ check, page, pic, open, soon, cup, track }) => {
    await open(track({ name: 'tour', id: 'cup', tab: 'teams' }));
    await page.locator('.team-fold-head', { hasText: 'Bay Nine' }).first().tap();
    await page.locator('.team-edit:visible').tap();
    const editor = page.locator('.roster:visible');
    const paste = async (text) => {
      await editor.locator('textarea').fill(text);
      await editor.getByRole('button', { name: 'Add these players' }).tap();
      return (await soon(() => editor.innerText(), (t) => /\d+ added/.test(t))).match(/\d+ added.*/)?.[0] ?? 'says nothing';
    };
    /** Who's saved, once it's them. */
    const names = async (want) => {
      const now = async () => (await cup()).teams.find((t) => t.id === 'bay').players.map((p) => p.name).join(', ');
      const got = await soon(now, (t) => t === want);
      return [got === want, got];
    };
    const first = await paste('1 Lee Laurel\n88 Quin Quince\nRae Reed');
    const again = await paste('1 lee laurel\n88 Quin  Quince\nRae Reed');
    const [once, saved] = await names('Lee Laurel, Mo Maple, Nat Nettle, Oz Oak, Pam Pine, Quin Quince, Rae Reed');
    check(once, `a list pasted twice adds nobody twice (${saved})`);
    check(first === '2 added, 1 already there' && again === '0 added, 3 already there', `and it says what it did ("${first}", then "${again}")`);
    await pic('team page');
    const cross = (i) => editor.getByRole('button', { name: 'Remove player' }).nth(i).tap();
    const ask = page.locator('.sheet', { hasText: 'Mo Maple' });
    await cross(1);
    check((await soon(() => ask.count(), (n) => n === 1)) === 1, 'removing a player asks first');
    await pic('team page asks');
    await ask.getByRole('button', { name: 'Cancel' }).tap();
    await ask.waitFor({ state: 'detached' });
    check((await names(saved))[0], 'and Cancel keeps them');
    await cross(1);
    await ask.locator('.btn.danger').tap();
    const left = 'Lee Laurel, Nat Nettle, Oz Oak, Pam Pine, Quin Quince, Rae Reed';
    const [gone, rest] = await names(left);
    check(gone, `Delete takes them off (${rest})`);
    await editor.getByRole('button', { name: '+ Player' }).tap();
    check((await names(left + ', '))[0], 'a new row is there');
    await cross(6);
    check((await names(left))[0] && !(await page.locator('.sheet').count()), 'and goes without a question while it’s empty');
    await editor.getByRole('button', { name: 'Done' }).tap();
    const text = (await page.locator('.team-fold-body:visible, .roster-peek').filter({ hasText: 'Rae Reed' }).first().innerText()).replace(/\s+/g, ' ');
    check(/#88 Quin Quince/.test(text) && !/# ?Rae/.test(text), `a player with no number has no “#” (${text})`);
  },
  // The Archive after closing: another scout's log, and a score that ends in a tie.
  async ({ check, page, pic, store, open, soon }) => {
    await store((db, put) => {
      const e = { id: 'over', name: 'Test Cup', status: 'closed', start: '2026-01-02', end: '2026-01-04', createdAt: 1, updatedAt: 1, tournamentId: 'cup', layoutIds: [], checklist: [] };
      put('events:index', [...(db['events:index'] ?? []), e]);
      put('event:over', e);
      put('track:matches', db['track:matches'].filter((m) => m.id !== 'bo' && m.id !== 'next'));
    });
    await open({ name: 'archive' });
    const row = page.locator('.arc-body .lib-row', { hasText: 'Test Cup' });
    /** What its row says, once it's that. */
    const kept = async (want, m) => {
      const says = await soon(async () => (await row.locator('td').allInnerTexts()).join(' | ').replace(/\s+/g, ' '), (t) => t.includes(want));
      check(says.includes(want), `${m} (${says})`);
    };
    await kept('| — | 3 rosters, 1 score, 1 tracked match |', 'it says what it has, and only real scores');
    await store((db, put) => {
      const [game] = Object.values(db).filter((v) => v?.id === 'bo' && v.points);
      put('track:matches', [...db['track:matches'], (({ points: _, ...m }) => m)(game)]);
      put('track:tournaments', db['track:tournaments'].map((t) => (t.id === 'cup' ? { ...t, games: t.games.map((g, i) => (i ? g : { ...g, sa: 3, sb: 3, upcoming: undefined })) } : t)));
    });
    await open({ name: 'archive' });
    await kept('| 0–0–1 | 3 rosters, 2 scores, 2 tracked matches |', 'a log and a tie that came in after closing count');
    await row.click();
    const panel = page.locator('.arc-open');
    await panel.scrollIntoViewIfNeeded();
    await pic('archive');
    const [file] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Share file' }).click()]);
    const sent = JSON.parse(readFileSync(await file.path(), 'utf8'));
    check(sent.matches.map((m) => m.id).sort().join() === 'ann,bo' && sent.tournament.games[0].sa === 3, `and they’re in the file that’s shared (${sent.matches.map((m) => m.staffName).join(', ')})`);
  },
  // Deleting the whole tournament, once it's over: from the Archive's old scouting.
  async ({ check, page, store, open, soon, rosters, sure, said, named, logs, bring }, device) => {
    await store((db, put) => {
      const e = { id: 'over', name: 'Test Cup', status: 'setup', start: '2026-01-02', end: '2026-01-04', createdAt: 1, updatedAt: 1, tournamentId: 'cup', layoutIds: [], checklist: [] };
      put('events:index', [...(db['events:index'] ?? []), e]);
      put('event:over', e);
    });
    await open({ name: 'archive' });
    await page.getByRole('button', { name: 'Delete Test Cup' }).click();
    await sure();
    check(!(await soon(() => page.locator('.arc-old', { hasText: 'Test Cup' }).count(), (n) => !n)), 'a deleted tournament is off the list');
    await named('no Test Cup', {
      'the game': ['Rivertown Hornets', 'Gil Grove', 'Hal Hazel'], 'Stats for the season': ['Cy Cedar', 'Hal Hazel', 'Rivertown Hornets'],
      'the replay': ['Seattle Uprising', 'Rivertown Hornets'], 'the combined game': ['Cedar', 'Hazel', 'Rivertown Hornets'],
    });
    await rosters('list');
    check(!(await said()).includes('Test Cup'), 'and off Rosters');
    // Its logs, from Stats for all tournaments.
    const sent = await logs();
    const listed = (at) => at.store((db) => db['track:tournaments'].filter((t) => t.name === 'Test Cup' && !t.gone).length);
    const back = await bring(sent);
    check((await listed({ store })) === 0, `its logs opened again here don’t bring it back ("${back}")`);
    const mate = await on(device, { cup: false });
    const got = await mate.bring(sent);
    check(got.startsWith('Added 2 matches') && got.includes('Test Cup was deleted, so its games are in Stats, All tournaments') && (await listed(mate)) === 0, `nor put it on a teammate’s list, and it says where its games are ("${got}")`);
    await mate.pic('no Test Cup-the log');
    await mate.named('a teammate’s, no Test Cup', { 'Stats for the season': ['Cy Cedar', 'Hal Hazel', 'Rivertown Hornets'], 'the replay': ['Seattle Uprising', 'Rivertown Hornets'] });
  },
];

await Promise.all(['iPhone 15', 'iPad Pro 11'].flatMap((device) => JOBS.map(async (job) => job(await on(device), device))));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
