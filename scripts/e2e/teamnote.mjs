// Suggest or report in the Dodgy menu (Goldy, Dec 25), on the built app (run after `npm run build`):
//   node scripts/e2e/teamnote.mjs [--device="iPhone 15"] [--shots=/some/folder]
// Typed and spoken notes go out, a note with no signal waits and sends itself. The real app is never contacted.
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')], permissions: ['microphone'] });
const got = [];
let signal = true;
await ctx.route('https://logistics.sewmischief.com/**', (r) => {
  if (!signal) return r.abort();
  if (r.request().url().endsWith('/api/notes')) got.push(r.request().postDataBuffer()?.toString('latin1') ?? '');
  return r.fulfill({ json: {}, headers: { 'access-control-allow-origin': new URL(server.url).origin, 'access-control-allow-credentials': 'true' } });
});
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n) => shots && page.screenshot({ path: `${shots}/${n}.png` });
const open = async () => {
  await page.getByRole('button', { name: 'Dodgy menu' }).click();
  const row = page.getByRole('button', { name: 'Suggest or report' });
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot('1-menu');
  await row.click();
  await page.getByRole('button', { name: 'Tap to talk' }).waitFor();
  await page.waitForTimeout(400);
};
const send = page.getByRole('button', { name: 'Send to Goldy' });
const done = async () => {
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Dodgy menu' }).click();
};

await page.goto(server.url);
await open();
await shot('2-note');
check(await send.isDisabled(), 'an empty note cannot be sent');
await page.getByLabel('Your note').fill('Make the dots bigger');
await page.getByLabel('Your name').fill('Sam');
await send.click();
await page.getByText('Sent to Goldy').waitFor();
await shot('4-sent');
check(got.length === 1 && got[0].includes('Make the dots bigger') && got[0].includes('Sam') && got[0].includes('Home, Dodgy v'), 'a typed note goes out with the name, page, and version');
await done();

await open();
check((await page.getByLabel('Your name').inputValue()) === 'Sam', 'it remembers the name');
await page.getByRole('button', { name: 'Tap to talk' }).click();
await page.getByRole('button', { name: 'Stop 0:02' }).waitFor();
await shot('3-talking');
check(await send.isDisabled(), 'it cannot be sent while still recording');
await page.getByRole('button', { name: /^Stop/ }).click();
await page.getByText('Recorded 0:02').waitFor();
await send.click();
await page.getByText('Sent to Goldy').waitFor();
const [, sound = ''] = got[1]?.split(/name="sound"[^\n]*\r\nContent-Type: audio\/wav\r\n\r\n/) ?? [];
const wav = Buffer.from(sound, 'latin1');
const secs = sound.startsWith('RIFF') ? wav.readUInt32LE(40) / wav.readUInt32LE(28) : 0;
const loudest = secs ? Math.max(...Array.from({ length: secs * 16000 }, (_, i) => Math.abs(wav.readInt16LE(44 + i * 2)))) : 0;
check(got.length === 2 && secs > 1.5 && secs < 4 && loudest > 500, `a spoken note goes out as a WAV that an iPhone can open (${secs.toFixed(1)} s, loudest ${loudest})`);
await done();

signal = false;
await open();
await page.getByLabel('Your note').fill('From the field');
await send.click();
await page.getByText('tries again').waitFor();
await shot('5-waiting');
check(got.length === 2, 'with no signal, the note waits');
signal = true;
await page.reload();
await page.getByRole('button', { name: 'Dodgy menu' }).waitFor();
for (let i = 0; i < 40 && got.length < 3; i++) await page.waitForTimeout(100);
check(got.length === 3 && got[2].includes('From the field'), 'it sends itself the next time Dodgy opens');
await page.reload();
await page.waitForTimeout(1500);
check(got.length === 3, 'and only once');
check(!errors.length, `no errors ${errors.join('; ')}`);
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
