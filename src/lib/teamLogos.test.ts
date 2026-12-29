import { fullAfter, roomAgain } from '../../scripts/test-device.mjs';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { clear } from 'idb-keyval';
import { teamLogoShelf } from '../../scripts/e2e/teamLogoShelf.mjs';

const { canShareLogos, dropOwnLogo, loadOwnLogos, loadPicks, saveOwnLogo, savePicks } = await import('./logos.ts');
const { checkLogos, removeLogoForTeam, shareLogo } = await import('./teamLogos.ts');

const coach = { id: 'c', name: 'Coach', level: 'game' };
const player = { id: 'p', name: 'Player', level: 'send' };
const logo = (id: string) => ({ id: 'my-abcdefgh' + id, name: 'Acme', url: 'data:image/webp;base64,AAAA', w: 512, h: 256 });

let team = teamLogoShelf();
let who: object | null = coach;
let signal: boolean | 'lost' = true;
let asked: string[] = [];
globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
  asked.push(`${init.method ?? 'GET'} ${new URL(url).pathname}`);
  if (!signal) throw new TypeError('Load failed');
  const a = team.answer(who, init.method ?? 'GET', String(url), init.body as string);
  if (signal === 'lost') throw new TypeError('Load failed');
  return new Response(JSON.stringify(a.body), { status: a.status });
}) as typeof fetch;

/** Another device, signed in as someone. */
async function device(as: object | null) {
  await clear();
  localStorage.clear();
  localStorage.setItem('team-plans', '1');
  who = as;
  asked = [];
}
beforeEach(async () => {
  team = teamLogoShelf();
  signal = true;
  await device(coach);
});

test('a sent logo reaches a teammate, who can use it but not remove it', async () => {
  await checkLogos();
  assert.equal(canShareLogos(), true);
  await saveOwnLogo(logo('0001'), 5);
  assert.equal(await shareLogo((await loadOwnLogos())[0]), undefined);
  assert.deepEqual(await loadOwnLogos(), [{ ...logo('0001'), at: 5, team: { by: 'Coach', mine: true }, sent: true }]);

  await device(player);
  await checkLogos();
  assert.equal(canShareLogos(), false);
  const [l] = await loadOwnLogos();
  assert.deepEqual([l.name, l.url, l.w, l.h, l.team], ['Acme', logo('').url, 512, 256, { by: 'Coach', mine: false }]);
  asked = [];
  await checkLogos();
  assert.deepEqual(asked, ['GET /api/logos'], 'the picture comes once');
  assert.match((await removeLogoForTeam(l.id))!, /someone else/);
  assert.equal((await loadOwnLogos()).length, 1);
});

test('removed for the team, it goes from every device, and your own ones and picks stay', async () => {
  await saveOwnLogo(logo('0001'));
  await saveOwnLogo(logo('0002'));
  await shareLogo(logo('0001'));
  await device(player);
  await saveOwnLogo(logo('0003'));
  await checkLogos();
  await savePicks({ id: 'f' }, { on: [logo('0001').id], own: {} });
  who = { ...coach, owner: true };
  team.answer(who, 'DELETE', 'https://x/api/logos/' + logo('0001').id);
  who = player;
  await checkLogos();
  assert.deepEqual((await loadOwnLogos()).map((l) => l.id), [logo('0003').id]);
  assert.equal((await loadPicks({ id: 'f' })).on.length, 1);
  who = coach;
  assert.match((await shareLogo(logo('0001')))!, /removed for the team before/);
});

test('when Goldy removes one, whoever sent it keeps a copy; removing your own takes it off here too', async () => {
  for (const id of ['0001', '0002']) {
    await saveOwnLogo(logo(id));
    await shareLogo(logo(id));
  }
  team.answer({ id: 'g', name: 'Goldy', level: 'game', owner: true }, 'DELETE', 'https://x/api/logos/' + logo('0001').id);
  await checkLogos();
  assert.deepEqual((await loadOwnLogos()).map((l) => [l.id, l.team?.by]).sort(), [[logo('0001').id, undefined], [logo('0002').id, 'Coach']]);
  assert.equal(await removeLogoForTeam(logo('0002').id), undefined);
  await checkLogos();
  assert.deepEqual((await loadOwnLogos()).map((l) => l.id), [logo('0001').id]);
});

test('a device that fills up as a logo is sent says nothing went wrong, and marks it later', async () => {
  await saveOwnLogo(logo('0001'));
  fullAfter(0);
  assert.equal(await shareLogo(logo('0001')), undefined);
  roomAgain();
  assert.equal((await loadOwnLogos())[0].team, undefined);
  assert.equal(team.logos.size, 1);
  await checkLogos();
  assert.deepEqual((await loadOwnLogos()).map((l) => [l.team?.by, l.sent]), [['Coach', true]]);
});

test('no signal, a lost answer, or signed out never loses a logo', async () => {
  await saveOwnLogo(logo('0001'));
  signal = false;
  assert.match((await shareLogo(logo('0001')))!, /Try again with signal/);
  signal = 'lost';
  await shareLogo(logo('0001'));
  assert.equal((await loadOwnLogos())[0].team, undefined);
  signal = true;
  await checkLogos();
  assert.deepEqual((await loadOwnLogos()).map((l) => l.team), [{ by: 'Coach', mine: true }], 'it had arrived');
  signal = false;
  await checkLogos();
  signal = true;
  who = null;
  await checkLogos();
  assert.equal((await loadOwnLogos()).length, 1);
  assert.equal(canShareLogos(), false);
  assert.match((await shareLogo(logo('0001')))!, /Sign in on Team/);
});

test('only a real picture from the team is kept', async () => {
  const id = logo('0001').id;
  team.logos.set(id, { ...logo('0001'), url: 'https://example.com/a.png', by: 'X', byId: 'x' });
  team.logos.set('../../bad', { ...logo('0002'), id: '../../bad' });
  team.logos.set(logo('0003').id, { ...logo('0003'), w: 'wide' });
  await checkLogos();
  assert.deepEqual(await loadOwnLogos(), []);
  assert.deepEqual(asked, ['GET /api/logos', 'GET /api/logos/' + id]);
  await dropOwnLogo(id);
});

test('a device where nobody signed in to the team’s app never asks', async () => {
  localStorage.clear();
  await checkLogos();
  assert.deepEqual(asked, []);
});
