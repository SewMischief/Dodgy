// Plan B step 3a checks (talk, type, or attach), on the built app (run after `npm run build`):
//   node scripts/e2e/voice.mjs [--device="Pixel 7"]
// Uses Chromium's fake microphone, so it proves the recording path, not a real phone's mic or speech: those are on
// the test checklist for a real iPhone and Android phone.
import { readFileSync } from 'node:fs';
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const device = devices[arg('device', 'iPad Pro 11')];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ ...device, serviceWorkers: 'block', permissions: ['microphone'], acceptDownloads: true });
const page = await ctx.newPage();
const closeSheets = async () => {
  for (const b of await page.locator('.sheet [aria-label="Close"]').all()) await b.click().catch(() => {});
};
const notes = () =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const o = indexedDB.open('keyval-store');
        o.onsuccess = () => {
          const s = o.result.transaction('keyval').objectStore('keyval');
          const r = s.get('gamenotes:index');
          r.onsuccess = () => {
            const list = r.result ?? [];
            const k = s.getAllKeys();
            k.onsuccess = () => done({ list, audio: k.result.filter((x) => String(x).startsWith('gamenotes:clip:')).length });
          };
        };
      }),
  );

await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(1200);
await page.evaluate(() => [...document.querySelectorAll('.side-rail button')].find((b) => b.textContent.trim() === 'Live')?.click());
await page.waitForTimeout(500);
await closeSheets();
await page.getByRole('button', { name: /Practice game/ }).click();
await page.waitForSelector('.practice-bar');
await closeSheets();

// Hold to talk for about two seconds.
const talk = page.getByRole('button', { name: 'Hold to talk' });
const box = await talk.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.waitForTimeout(400);
check(((await talk.textContent()) ?? '').includes('Talking'), 'holding shows ● Talking');
// The tap buttons keep working while it records: the main thread stays free.
const lag = await page.evaluate(() => new Promise((done) => { const t = performance.now(); setTimeout(() => done(performance.now() - t), 0); }));
check(lag < 50, `the page stays responsive while recording (${Math.round(lag)} ms)`);
await page.waitForTimeout(1600);
await page.mouse.up();
await page.waitForTimeout(1500);
let n = await notes();
const clip = n.list.find((x) => x.kind === 'clip');
check(!!clip && clip.bytes > 0 && n.audio === 1, `letting go saves the clip on this point (${clip?.mime}, ${Math.round((clip?.bytes ?? 0) / 1024)} KB, ${clip?.ms} ms)`);
check(!!clip && clip.bytes / (clip.ms / 1000) < 6000, `it records at speech quality (${Math.round((clip?.bytes ?? 0) / ((clip?.ms ?? 1) / 1000) / 1024 * 8)} kbps)`);

// A typed note.
await page.getByRole('button', { name: 'Match menu' }).click();
await page.getByRole('button', { name: /Add a note/ }).click();
await page.getByPlaceholder('Type or paste a note').fill('Their snake player bumps late');
await page.getByRole('button', { name: 'Save note' }).click();
await page.waitForTimeout(500);
n = await notes();
check(n.list.some((x) => x.kind === 'text' && x.text === 'Their snake player bumps late'), 'a typed note lands on the timeline');

// An attached text file.
await page.getByRole('button', { name: 'Match menu' }).click();
await page.getByRole('button', { name: /Add a note/ }).click();
await page.locator('.sheet input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Left side heavy on breakout') });
await page.waitForTimeout(600);
n = await notes();
check(n.list.some((x) => x.kind === 'text' && x.text === 'Left side heavy on breakout'), 'an attached text file becomes a note');

// Backups: with clips by default, and a switch to leave the audio out.
await page.locator('.match-top [aria-label="Back"]').click();
await page.waitForTimeout(400);
await closeSheets();
await page.evaluate(() => document.querySelector('.side-rail .rail-logo-btn')?.click());
await page.getByRole('button', { name: /Back up everything/ }).waitFor();
check(await page.locator('.voice-clips').isVisible(), 'Your profile shows how much the voice clips use');
const sizeOf = async () => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Back up everything/ }).click()]);
  const j = JSON.parse(readFileSync(await d.path(), 'utf8'));
  return j.idb.filter(([k]) => k.startsWith('gamenotes:clip:')).length;
};
check((await sizeOf()) === 1, 'Back up everything includes the clip');
await page.getByLabel('With voice clips').uncheck();
check((await sizeOf()) === 0, 'unticking "With voice clips" leaves the audio out');

// Cleanup asks first for a clip that isn't in a Close out.
await page.getByRole('button', { name: /not closed out yet/ }).click();
check(await page.getByText(/would be gone for good/).isVisible(), 'clearing a clip not yet closed out asks first');
await page.getByRole('button', { name: 'Clear them' }).click();
await page.waitForTimeout(500);
n = await notes();
check(n.audio === 0 && n.list.find((x) => x.kind === 'clip')?.cleared === true, 'after the OK, the audio is cleared and the note stays');

// End practice takes its notes with it.
await page.evaluate(() => [...document.querySelectorAll('.side-rail button')].find((b) => b.textContent.trim() === 'Live')?.click());
await page.waitForTimeout(400);
await closeSheets();
await page.getByRole('button', { name: /Practice game/ }).click();
await page.locator('.practice-bar button').click();
await page.waitForTimeout(600);
n = await notes();
check(n.list.length === 0, 'End practice clears the practice game’s notes too');

await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
