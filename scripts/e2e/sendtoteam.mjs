// Send to team, events made from a trip, and the team's default tournament (Dec 28), on the built app (run after
// `npm run build`):
//   node scripts/e2e/sendtoteam.mjs [--device="iPhone 15"] [--shots=/some/folder]
// An event and the team's trip end up with the same name, place, dates, and teams. The real team's app is never
// contacted (teamTrips.mjs answers for it). The parts don't depend on each other, so they run at the same time.
import { chromium, devices, openMenuItem, openMode, serveDist } from './serve.mjs';
import { teamTrips } from './teamTrips.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const CUP = 'world-cup-2026';
const OPEN = { name: 'Test Open', place: 'Test City', start: '2027-06-01', end: '2027-06-03' };

/** A new device that talks to `team`. `opened`: someone opened Team on it. */
async function device(team, { opened = false, canSend } = {}) {
  const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')], serviceWorkers: 'block' });
  await team.join(ctx, canSend);
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const sheet = page.locator('.sheet');
  const d = { page, sheet, main: sheet.locator('.sheet-actions .primary') };
  const home = async () => {
    if (page.url().startsWith('http')) await page.evaluate(() => { localStorage.removeItem('dodgy:place'); sessionStorage.clear(); });
    await page.goto(server.url);
    await page.locator('.start-modes').waitFor();
  };
  d.home = home;
  /** Prep, from the start, on this event. */
  d.prep = async (name) => {
    await home();
    await openMode(page, 'Prep');
    await page.locator('.ev-card').first().waitFor();
    if (name) await d.pick(name);
  };
  d.pick = async (name) => {
    await page.locator('.ev-card', { hasText: name }).first().click();
    await page.locator('.ev-title', { hasText: name }).waitFor();
    await page.locator('.ev-left').waitFor();
  };
  d.saved = (key) => page.evaluate((key) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => { const g = o.result.transaction('keyval').objectStore('keyval').get(key); g.onsuccess = () => done(g.result); };
  }), key);
  d.edit = (key, change) => page.evaluate(([key, change]) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const t = o.result.transaction('keyval', 'readwrite');
      const st = t.objectStore('keyval');
      st.get(key).onsuccess = (e) => st.put(new Function('return ' + change)()(e.target.result), key);
      t.oncomplete = () => done();
    };
  }), [key, String(change)]);
  /** The event, with its tournament and its teams' names. */
  d.event = async (name) => {
    const s = (await d.saved('events:index')).find((e) => e.name === name);
    if (!s) return undefined;
    const e = await d.saved('event:' + s.id);
    const tour = (await d.saved('track:tournaments')).find((t) => t.id === e.tournamentId);
    return { ...e, tour, teams: (tour?.teams ?? []).map((t) => t.name) };
  };
  d.newEvent = async (name, { place = '', start = '' } = {}) => {
    await d.prep();
    await page.locator('.pg-add').click();
    await page.getByPlaceholder('e.g. Season Opener 2027').fill(name);
    if (place) await page.getByPlaceholder('e.g. Kissimmee, FL').fill(place);
    if (start) await sheet.locator('input[type=date]').first().fill(start);
    await page.getByRole('button', { name: 'Create event' }).click();
    await page.locator('.ev-title', { hasText: name }).waitFor();
  };
  /** Adds teams on Rosters, from the Library when it has them, then comes back. */
  d.addTeams = async (event, ...names) => {
    await page.locator('.ev-left-item', { hasText: 'Add the teams' }).click();
    await page.getByRole('button', { name: 'Add teams from Library' }).click();
    for (const t of names) await page.locator('.lib-pick button', { hasText: t }).first().click();
    await page.getByRole('button', { name: `Add ${names.length} picked` }).click();
    await page.locator('.ro-team').nth(names.length - 1).waitFor();
    await d.prep(event);
  };
  d.open = async () => {
    await page.locator('.ev-event').getByRole('button', { name: 'Send to team' }).click();
    await sheet.locator('.sheet-actions .primary:not(:text("Checking"))').waitFor();
  };
  d.send = async () => {
    await d.main.click();
    await sheet.getByText('Sent.').waitFor();
  };
  d.says = (t) => sheet.getByText(t).waitFor().then(() => true, () => false);
  d.shot = (n) => shots && page.screenshot({ path: `${shots}/${n}.png` });
  await home();
  await page.waitForTimeout(1500); // first-start steps
  if (opened) await page.evaluate(() => localStorage.setItem('team-ticker', 'ask'));
  return d;
}
const newTeam = () => {
  const team = teamTrips(server.url.slice(0, -1));
  team.add(CUP, { name: 'World Cup 2026' });
  return team;
};
const only = (team) => [...team.trips.values()].filter((t) => t.id !== CUP);

const parts = {
  async 'who can send, and what goes'() {
    const team = newTeam();
    const d = await device(team);
    await d.newEvent('Test Open 2027', { place: 'Test City' });
    await d.addTeams('Test Open 2027', 'Seattle Uprising', 'Houston Heat');
    team.signedIn = false;
    await d.open();
    check((await d.says('Sign in on Team first')) && (await d.main.innerText()) === 'Open Team' && !team.saves.length, 'signed out, it says to sign in and sends nothing');
    Object.assign(team, { signedIn: true, canSend: false });
    await d.prep('Test Open 2027');
    await d.open();
    check((await d.says('you can’t send them')) && (await d.main.isDisabled()) && !(await d.sheet.getByRole('button', { name: 'A new trip' }).count()), 'someone who can’t send can’t start a trip');
    team.canSend = true;
    await d.prep('Test Open 2027');
    await d.open();
    check((await d.says('Which trip is this?')) && (await d.main.isDisabled()), 'with no trip of that name, it asks which one before sending');
    await d.shot('ask');
    await d.sheet.getByRole('button', { name: 'A new trip' }).click();
    await d.shot('ready');
    await d.send();
    await d.shot('sent');
    check(JSON.stringify(Object.keys(team.saves[0]).sort()) === '["base","end","id","name","place","start","teams"]', 'only the name, place, dates, and teams go');
    check(team.saves[0].teams.join() === 'Seattle Uprising,Houston Heat' && team.saves[0].place === 'Test City', 'with the teams from its roster page');
    await d.main.click();
    const app = d.page.frameLocator('.tm-page iframe');
    check(await app.locator('li', { hasText: 'team ' + team.saves[0].id }).first().waitFor().then(() => true), 'Open Trip opens the team’s app on that trip');
  },

  async 'never a second trip'() {
    const team = newTeam();
    const [d, other] = await Promise.all([device(team), device(team)]);
    await Promise.all([d.newEvent('Test Open 2027'), other.newEvent('Test Open 2027')]);
    await d.open();
    await d.sheet.getByRole('button', { name: 'A new trip' }).click();
    team.save = 'never';
    await d.main.click();
    check(await d.says('Couldn’t reach'), 'a send that never got there says so');
    team.save = 'works';
    await other.open();
    await other.sheet.getByRole('button', { name: 'A new trip' }).click();
    await other.send();
    await d.main.click();
    check((await d.says('The team already has this.')) && only(team).length === 1, 'another device sent it in between, so sending again finds that one');
    check((await d.event('Test Open 2027')).teamTrip.id === only(team)[0].id, 'and the event remembers it');

    // The answer is lost, then the trip is removed: its id can't be used again.
    await d.newEvent('Fake City 2027');
    await d.open();
    await d.sheet.getByRole('button', { name: 'A new trip' }).click();
    team.save = 'lost';
    await d.main.click();
    await d.says('Couldn’t reach');
    team.save = 'works';
    await d.main.click();
    check((await d.says('The team already has this.')) && only(team).length === 2, 'after a lost answer, sending again in the same sheet doesn’t make a second one');
    const lost = only(team).find((t) => t.name === 'Fake City 2027').id;
    await d.newEvent('Late One 2027');
    await d.open();
    await d.sheet.getByRole('button', { name: 'A new trip' }).click();
    team.save = 'lost';
    await d.main.click();
    await d.says('Couldn’t reach');
    team.save = 'works';
    team.remove(team.saves.at(-1).id);
    await d.main.click();
    check(await d.says('This trip was removed'), 'one that got there and was then removed says so');
    await d.sheet.getByRole('button', { name: 'Send it as a new one' }).click();
    await d.send();
    check(only(team).filter((t) => t.name === 'Late One 2027').length === 1 && team.trips.has(lost), 'and can go again as a new one');
  },

  async 'both sides keep what changed'() {
    const team = newTeam();
    const d = await device(team);
    team.add('open', { ...OPEN, teams: ['Houston Heat', 'Nobody Yet'], version: 3 });
    await d.newEvent('Test Open'); // no first day, so Dodgy adds this year
    const typed = `Test Open ${new Date().getFullYear()}`;
    await d.addTeams(typed, 'Seattle Uprising');
    await d.open();
    check(!(await d.sheet.getByText('Which trip').count()) && (await d.says('New for the team: Seattle Uprising.')), 'a year Dodgy added doesn’t hide the trip of that name');
    await d.shot('mixed');
    await d.send();
    const trip = () => team.trips.get('open');
    check(only(team).length === 1 && trip().name === 'Test Open' && trip().place === 'Test City' && trip().start === OPEN.start, 'the trip keeps its own name, place, and dates');
    check(trip().teams.join() === 'Houston Heat,Nobody Yet,Seattle Uprising', 'one team here never replaces the ones it has');
    const e = await d.event('Test Open 2027');
    check(e?.start === OPEN.start && e.place === 'Test City' && e.teams.join() === 'Seattle Uprising,Houston Heat,Nobody Yet', 'and the event gets the rest, with the right year');
    check(e?.tour.name === 'Test Open 2027', 'its tournament has the new name too');

    team.change('open', { place: 'New Place', teams: ['Seattle Uprising', 'Houston Heat', 'Late Entry'] });
    await d.prep('Test Open 2027');
    await d.open();
    check((await d.says('New in this event: the place and Late Entry.')) && (await d.says('Comes off this event: Nobody Yet.')) && (await d.main.innerText()) === 'Add it here', 'a change on the team’s side comes here, and nothing old is sent back');
    await d.shot('bring');
    await d.main.click();
    await d.says('Added.');
    check(team.saves.length === 1 && (await d.event('Test Open 2027')).teams.join() === 'Seattle Uprising,Houston Heat,Late Entry', 'with nothing to send, nothing is sent');

    // Someone changes it while the sheet is open, and both have another place.
    await d.edit('event:' + (await d.event('Test Open 2027')).id, (e) => ({ ...e, place: 'My Place' }));
    await d.prep('Test Open 2027');
    await d.open();
    check(await d.says('New for the team: the place.'), 'only what changed here goes');
    team.change('open', { place: 'Third Place' });
    await d.main.click();
    check((await d.says('It changed on the team’s side')) && trip().place === 'Third Place', 'a change made while the sheet is open isn’t overwritten');
    await d.shot('clash');
    await d.sheet.getByRole('button', { name: 'Use this event’s: My Place' }).click();
    await d.send();
    check(trip().place === 'My Place' && trip().teams.join() === 'Seattle Uprising,Houston Heat,Late Entry', 'until you say to use this event’s');
  },

  async 'a send that ends after another event was picked'() {
    const team = newTeam();
    const d = await device(team);
    await d.newEvent('Test Open 2027');
    await d.open();
    await d.sheet.getByRole('button', { name: 'A new trip' }).click();
    team.save = 'slow';
    await d.main.click();
    await d.sheet.getByRole('button', { name: 'Close' }).click();
    await d.pick('World Cup 2026');
    await d.page.waitForTimeout(2500);
    check((await d.page.locator('.ev-title').innerText()) === 'World Cup 2026', 'the page stays on the event you picked');
    check((await d.event('Test Open 2027')).teamTrip.version === 1, 'and the send still counts');
  },

  async 'an event made from a trip'() {
    const team = newTeam();
    const d = await device(team);
    // Two teams of one name, and one the Library doesn't have.
    const library = await d.saved('library:teams');
    const twice = library.find((t) => (t.division ?? 'Pro X-Ball') === 'Pro X-Ball' && t.players.length && library.some((x) => x !== t && x.key === t.key));
    team.add('open', { ...OPEN, teams: ['Seattle Uprising', twice.name, 'Nobody Yet'] });
    await d.prep();
    await d.page.locator('.pg-add').click();
    const signIn = d.sheet.getByRole('button', { name: 'Open Team to sign in' });
    const offersSignIn = () => signIn.waitFor().then(() => true, () => false);
    check((await offersSignIn()) && !team.asked, 'a device that never opened Team doesn’t ask for trips, and offers to');
    await d.shot('no-team');
    team.signedIn = false;
    await d.page.evaluate(() => localStorage.setItem('team-ticker', 'ask'));
    await d.prep();
    await d.page.locator('.pg-add').click();
    check(await offersSignIn(), 'signed out, it does too');
    await signIn.click();
    check(await d.page.locator('.tm-page iframe').waitFor().then(() => true, () => false), 'and it opens Team');
    team.signedIn = true;
    const reasons = [];
    for (const change of [() => (team.down = true), () => Object.assign(team, { down: false, trips: new Map([[CUP, team.trips.get(CUP)]]) }), () => team.trips.clear()]) {
      const trips = new Map(team.trips);
      change();
      await d.page.evaluate(() => localStorage.setItem('team-ticker', 'ask'));
      await d.prep();
      await d.page.locator('.pg-add').click();
      await d.sheet.locator('.from-trip p').waitFor();
      reasons.push(await d.sheet.locator('.from-trip p').innerText());
      team.trips = trips;
    }
    check(/^Couldn’t reach the team’s app/.test(reasons[0]) && reasons[1] === 'Every trip is here already.' && reasons[2] === 'There’s nothing on Team › Trip yet.', `with no trip to pick, it says why: ${reasons.join(' | ')}`);
    await d.page.evaluate(() => localStorage.setItem('team-ticker', 'ask'));
    await d.prep();
    await d.page.locator('.pg-add').click();
    const pick = d.sheet.locator('.from-trip button', { hasText: 'Test Open' });
    await pick.waitFor();
    check(!(await d.sheet.locator('.from-trip button', { hasText: 'World Cup' }).count()), 'a new event can start from a trip that isn’t here yet');
    await d.shot('from-trip');
    await pick.click();
    await d.page.locator('.ev-title', { hasText: 'Test Open 2027' }).waitFor();
    const e = await d.event('Test Open 2027');
    check(e.place === 'Test City' && e.start === OPEN.start && e.checklist.length > 0 && e.teams.join() === ['Seattle Uprising', twice.name, 'Nobody Yet'].join(), 'one tap fills in its place, dates, and teams');
    check(e.tour.teams[0].players.length > 0 && !e.tour.teams[1].players.length && !e.tour.teams[2].players.length, 'with rosters only where the Library has just one team of that name');
    const which = d.page.locator('.ev-left-item', { hasText: `Which ${twice.name} is it?` });
    check((await which.count()) === 1 && (await d.page.locator('.ev-left-item', { hasText: '1 roster is empty' }).count()) === 1, 'the other one is asked about');
    await d.shot('which');
    await which.click();
    await d.page.locator('.ro-team', { hasText: 'which one?' }).click();
    await d.shot('which-one');
    await d.page.getByRole('button', { name: /^Pro \d+ players$/ }).click();
    await d.page.locator('.ro-team', { hasText: twice.name }).getByText(/\d+ players/).waitFor();
    // It shows before it's saved, and this leaves the page faster than a person could.
    for (let i = 0; i < 30 && (await d.event('Test Open 2027')).tour.teams[1].lib !== twice.id; i++) await d.page.waitForTimeout(100);
    await d.prep('Test Open 2027');
    check(!(await which.count()) && (await d.event('Test Open 2027')).tour.teams[1].lib === twice.id, 'picking one fills in its roster');
    await d.open();
    check(await d.says('The team already has this.'), 'and there’s nothing to send');
  },

  // Goldy (Dec 28) looked for a tournament among the events, and it was only under New event.
  async 'a trip shows with the events'() {
    const team = newTeam();
    team.add('open', { ...OPEN, teams: ['Seattle Uprising', 'Houston Heat'] });
    team.add('over', { name: 'Over Open', start: '2024-06-01', end: '2024-06-03' });
    const [d, mate] = await Promise.all([device(team, { opened: true }), device(team, { opened: true, canSend: false })]);
    await Promise.all([d.prep(), mate.prep()]);
    const add = d.page.locator('.ev-card.add');
    await add.waitFor();
    await d.page.waitForTimeout(600);
    check((await add.count()) === 1 && /Test Open/.test(await add.innerText()), 'a trip that isn’t here yet, and isn’t over, shows with the events');
    const [card, wide] = [await add.boundingBox(), d.page.viewportSize().width];
    check(card.x >= 0 && card.x + card.width <= wide, 'and it’s on screen without scrolling');
    await mate.page.waitForTimeout(600);
    check(!(await mate.page.locator('.ev-card.add').count()), 'teammates don’t see it');
    await mate.page.locator('.pg-add').click();
    await mate.page.waitForTimeout(800);
    check(!(await mate.page.locator('.from-trip').count()), 'or any word of it under New event');
    await d.shot('with-events');
    await add.dblclick();
    await d.page.locator('.ev-title', { hasText: 'Test Open 2027' }).waitFor();
    await d.page.waitForTimeout(600);
    const e = await d.event('Test Open 2027');
    check(e.place === 'Test City' && e.checklist.length > 0 && !!e.trip?.packing.length && e.teams.join() === 'Seattle Uprising,Houston Heat', 'one tap adds it, with its teams and the usual lists');
    check((await d.saved('events:index')).filter((x) => x.name === 'Test Open 2027').length === 1 && !(await add.count()), 'once, even on a double tap');
    const on = await d.page.locator('.ev-card.on').boundingBox();
    check(on.x >= 0 && on.x + on.width <= wide, 'the picked event is on screen in the list');
    await d.shot('with-events-added');
    await d.home();
    check(await d.page.getByRole('button', { name: 'Waiting for the Test Open 2027 layout' }).waitFor().then(() => true, () => false), 'and Home shows "Waiting for layout"');
  },

  async 'closed events and trips to add'() {
    const team = newTeam();
    team.add('open', OPEN);
    team.add('late', { ...OPEN, name: 'Late Open', start: '2027-08-01', end: '2027-08-03' });
    const d = await device(team, { opened: true });
    await d.prep();
    const row = d.page.locator('.ev-home > .ev-strip');
    const add = row.locator('.ev-card.add');
    await add.filter({ hasText: 'Test Open' }).click();
    await d.page.locator('.ev-title', { hasText: 'Test Open 2027' }).waitFor();
    // Everything that isn't closed gets closed, the new one last.
    const names = (await d.saved('events:index')).filter((e) => e.status !== 'closed' && e.name !== 'Test Open 2027').map((e) => e.name);
    for (const name of [...names, 'Test Open 2027']) {
      await row.locator('.ev-card', { hasText: name }).click();
      await d.page.locator('.ev-title', { hasText: name }).waitFor();
      await d.page.getByRole('button', { name: 'Close out' }).click();
      await d.page.locator('.ev-closed .ev-card', { hasText: name }).waitFor();
    }
    await d.page.waitForTimeout(600);
    check((await row.innerText()).includes('Late Open') && (await row.locator('.ev-card').count()) === 1, 'with every event closed, a trip to add still shows, and a closed event’s trip isn’t offered again');
    await d.shot('all-closed');
    await d.page.getByRole('button', { name: 'Reopen' }).click();
    await row.locator('.ev-card.on', { hasText: 'Test Open 2027' }).waitFor();
    check((await add.count()) === 1, 'Reopen puts it back beside the trip');
  },

  async 'a trip that an event here became'() {
    const team = newTeam();
    team.add('open', OPEN);
    const d = await device(team, { opened: true });
    const add = d.page.locator('.ev-card.add');
    await d.newEvent('My Own 2027');
    await add.waitFor();
    const other = await d.page.context().newPage();
    await other.goto(server.url);
    await openMode(other, 'Prep');
    await other.locator('.ev-card.add').waitFor();
    await d.open();
    await d.sheet.getByRole('button', { name: /^Test Open/ }).click();
    await d.main.click();
    await d.sheet.locator('[role=status]').waitFor();
    await d.page.keyboard.press('Escape');
    await d.page.waitForTimeout(500);
    check(!(await add.count()), 'once it’s that trip, the trip isn’t offered any more');
    await other.locator('.ev-card.add').click();
    await other.locator('.ev-card.add').waitFor({ state: 'detached' });
    const linked = [];
    for (const { id } of await d.saved('events:index')) if ((await d.saved('event:' + id)).teamTrip?.id === 'open') linked.push(id);
    check(linked.length === 1, `and a page left open can’t add it again (${linked.length})`);
    check((await other.locator('.ev-title').innerText()) === 'Test Open 2027', 'it opens the event that has it');
  },

  // A phone with the team's plans, where Team wasn't opened since, never asked for trips (Dec 28).
  async 'a device that only has the team’s plans'() {
    const team = newTeam();
    team.add('open', OPEN);
    const d = await device(team);
    await d.page.evaluate(() => localStorage.setItem('team-plans', '1'));
    await d.prep();
    check(await d.page.locator('.ev-card.add', { hasText: 'Test Open' }).waitFor().then(() => true, () => false), 'shows the trip with the events');
    await d.page.locator('.pg-add').click();
    check(await d.sheet.locator('.from-trip button', { hasText: 'Test Open' }).waitFor().then(() => true, () => false), 'and under New event');
    team.default = 'open';
    await d.home();
    check(await d.page.getByRole('button', { name: 'Waiting for the Test Open 2027 layout' }).waitFor().then(() => true, () => false), 'and its Home follows the default');
  },

  async 'a new event on All events leads too'() {
    const team = newTeam();
    team.add('open', OPEN);
    const d = await device(team, { opened: true });
    await d.prep('World Cup 2026');
    await openMenuItem(d.page, 'All events');
    await d.page.locator('.event-group').first().waitFor();
    await d.page.locator('.pg-add').click();
    await d.sheet.locator('.from-trip button', { hasText: 'Test Open' }).click();
    await d.page.locator('.event-group', { hasText: 'Test Open 2027' }).waitFor();
    await d.home();
    check(await d.page.getByRole('button', { name: 'Waiting for the Test Open 2027 layout' }).waitFor().then(() => true, () => false), 'an event made there is the one Home shows');
  },

  async 'the default for everyone'() {
    const team = newTeam();
    const [d, mate, own] = await Promise.all([device(team, { opened: true }), device(team, { opened: true, canSend: false }), device(team, { opened: true, canSend: false })]);
    const make = d.page.getByRole('button', { name: 'Make it everyone’s default' });
    const back = d.page.getByRole('button', { name: 'Go back to World Cup 2026' });
    const waits = (x) => x.page.getByRole('button', { name: 'Waiting for the Test Open 2027 layout' });
    await Promise.all([d.newEvent('Test Open 2027', { place: 'Test City', start: OPEN.start }), mate.prep(), own.newEvent('My Own 2027')]);
    await make.waitFor();
    check(!(await mate.page.getByText('everyone’s default').count()), 'only someone who can send sees the button');
    await d.shot('default-a');
    team.add('hidden', { ...OPEN, name: 'Hidden Cup', teams: [] });
    await mate.page.locator('.pg-add').click();
    await mate.page.getByPlaceholder('e.g. Season Opener 2027').waitFor();
    await mate.page.waitForTimeout(1000);
    check(!(await mate.page.getByText('Hidden Cup').count()), 'teammates aren’t offered a trip nobody made the default');
    await mate.shot('hidden');
    team.remove('hidden');
    await make.click();
    await d.says('Which trip is this?');
    check(await d.main.isDisabled(), 'the team has to have it first, so it asks which trip it is');
    await d.sheet.getByRole('button', { name: 'A new trip' }).click();
    await d.shot('default-send');
    check(team.default === '' && !team.saves.length, 'nothing goes before the tap');
    await d.main.click();
    await d.page.getByText('Everyone’s default', { exact: true }).waitFor();
    await d.shot('default-b');
    await d.sheet.waitFor({ state: 'detached' });
    check(team.default === only(team)[0].id && team.saves.length === 1, 'one tap sends it, and makes it the default');
    await d.pick('World Cup 2026');
    check((await make.count()) === 1 && !(await back.count()), 'World Cup 2026 isn’t the default now');
    await d.pick('Test Open 2027');

    team.change(team.default, { teams: ['Seattle Uprising', 'Heat'] });
    await Promise.all([mate.home(), own.home()]);
    await waits(mate).waitFor();
    check(true, 'everyone’s Home switches to it');
    await mate.shot('default-home');
    const e = await mate.event('Test Open 2027');
    check(e.place === 'Test City' && e.start === OPEN.start && !e.checklist.length, 'with its place and dates');
    await own.page.waitForTimeout(800);
    check(!!(await own.event('Test Open 2027')) && !(await waits(own).count()), 'someone who picked another event keeps it, and has the new one too');
    await mate.page.getByRole('button', { name: 'Scout', exact: true }).click();
    check(await mate.page.getByText('Test Open 2027').first().waitFor().then(() => true, () => false), 'Scout opens on it');
    await mate.prep('World Cup 2026');
    await mate.home();
    await mate.page.waitForTimeout(800);
    check(!(await waits(mate).count()), 'someone who goes back to World Cup 2026 stays there');

    await d.home();
    await waits(d).waitFor();
    await d.prep('Test Open 2027');
    await back.click();
    await make.waitFor();
    check(team.default === '', 'going back is one tap');
    await d.home();
    await d.page.getByRole('button', { name: 'Plan on World Cup 2026' }).waitFor();
    check(true, 'and Home is on World Cup 2026 again');
    await Promise.all([mate.home(), own.home()]);
    await Promise.all([mate, own].map((x) => x.page.waitForTimeout(1200)));
    check(!(await mate.event('Test Open 2027')) && !(await own.event('Test Open 2027')) && !!(await own.event('My Own 2027')), 'and it’s hidden from teammates who never used it');

    team.save = 'never';
    await d.prep('Test Open 2027');
    await make.click();
    check(await d.page.getByText('Couldn’t reach the team’s app').waitFor().then(() => true, () => false) && team.default === '', 'with no signal it says so');
  },

  async 'World Cup 2026 is found by its name'() {
    const team = newTeam();
    const d = await device(team);
    await d.prep('World Cup 2026');
    await d.open();
    await d.send();
    check(team.saves[0].id === CUP && team.trips.size === 1 && team.trips.get(CUP).teams.length === 24, 'World Cup 2026 is found by its name');
  },
};
const part = arg('part');
await Promise.all(Object.entries(parts).filter(([name]) => !part || name.includes(part)).map(([name, run]) => run().catch((e) => check(false, `${name}: ${e.message.split('\n').slice(0, 3).join(' ')}`))));
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
