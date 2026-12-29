// Adding a rulebook in Library, on the built app (run after `npm run build`):
//   node scripts/e2e/rulebooks.mjs [--device="iPad Pro 11"] [--shots=/some/folder]
// The PDFs are made up here, so no league's text is in the repo.
import { chromium, devices, openSettings, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();

const maker = await (await browser.newContext()).newPage();
const parts = ['Players', 'Gear', 'The field', 'Starting', 'Hits'];
const pdf = async (html) => {
  await maker.setContent(`<style>body{font:11pt Arial}</style>${html}`);
  return maker.pdf({ format: 'Letter' });
};
const rule = (p, r) => `The ${p.toLowerCase()} part has ${r} made up flamingo rules, and each one is long enough to need two lines when it is printed on a page.`;
const numbered = await pdf(parts.map((p, c) => `<h2>${c + 1}. ${p}</h2>${[1, 2, 3, 4].map((r) => `<p>${c + 1}.${r} ${rule(p, r)}</p>`).join('')}`).join(''));
const plain = await pdf(parts.map((p) => `<div style="break-after:page"><h2>${p}</h2><p>${rule(p, 1)}</p></div>`).join(''));
const scan = await pdf('<svg width="300" height="300"><circle cx="150" cy="150" r="99"/></svg>');

const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')], serviceWorkers: 'block' });
await ctx.route(/logistics/, (r) => r.abort());
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
let reader = 0;
page.on('request', (r) => { if (/pdf[.-](reader|worker)/.test(r.url())) reader++; });
const shot = async (n) => {
  if (shots) await page.screenshot({ path: `${shots}/${n}.png` });
};
const home = async () => {
  if (page.url().startsWith('http')) await page.evaluate(() => { localStorage.removeItem('dodgy:place'); sessionStorage.clear(); });
  await page.goto(server.url);
  await page.locator('.start-modes').waitFor();
};
const books = async () => {
  await home();
  await openSettings(page, 'Library');
  await page.locator('.lib-tab', { hasText: 'Rulebooks' }).click();
  await page.getByRole('button', { name: '+ Add rulebook' }).waitFor();
};
const pick = (name, buffer) => page.locator('.lib-panel input[type=file]').setInputFiles({ name, mimeType: 'application/pdf', buffer });
const sheet = page.locator('.sheet');
const names = () => page.locator('.lib-book span').evaluateAll((s) => s.map((x) => x.firstChild.textContent));
const nxl = ['NXL Pro X-Ball', 'NXL Divisional X-Ball', 'WNXL Pro X-Ball'];

try {
  await home();
  await page.waitForTimeout(1500); // first-start steps
  await books();
  check((await names()).join() === nxl.join(), 'Library lists the NXL books');
  check(reader === 0, 'the PDF reader isn’t loaded until a PDF is picked');
  await shot('list');

  await page.route('**/pdf.worker*', (r) => r.abort());
  await pick('made-up_league.pdf', numbered);
  await page.getByRole('alert').getByText('needs a signal').waitFor();
  await page.unroute('**/pdf.worker*');
  await pick('made-up_league.pdf', numbered);
  await sheet.waitFor();
  check((await sheet.locator('#book-name').inputValue()) === 'made up league', 'the file’s name is the first name offered');
  check((await sheet.innerText()).includes('Found 5 chapters, 20 rules.'), 'it says what it found');
  await sheet.locator('#book-name').fill('Made Up League 2027');
  await shot('add');
  await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  const own = page.locator('.lib-own .lib-book');
  await own.waitFor();
  await shot('added');
  check((await names()).at(-1) === 'Made Up League 2027', 'it’s in the list');

  await own.click();
  await page.locator('.rules-foot', { hasText: 'From made-up_league.pdf' }).waitFor();
  check((await page.locator('.pg-pick > span').innerText()) === 'Made Up League 2027', 'a tap opens it in Rules');
  check((await page.locator('.rd-chapter').count()) === 5 && (await page.locator('.rule-card').count()) === 20, 'with its chapters and rules');
  await shot('rules');
  await page.getByRole('button', { name: 'Bookmark' }).first().click();
  await page.getByRole('button', { name: 'Note', exact: true }).last().click();
  await sheet.locator('textarea').fill('Ask about this one');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await page.locator('.rule-card .note').waitFor();
  const light = (s) => page.locator(s).first().evaluate((x) => {
    const sum = (c) => c.match(/[\d.]+/g).slice(0, 3).reduce((a, n) => a + Number(n), 0);
    const { color, backgroundColor } = getComputedStyle(x);
    return Math.abs(sum(color) - sum(backgroundColor)) > 300;
  });
  check(await light('.rule-card .note'), 'a note on a rule stands out from what it’s written on');
  await shot('note');
  const topics = page.getByRole('button', { name: 'Topics ›' });
  const side = async () => { if (await topics.isVisible()) await topics.click(); };
  await side();
  await page.getByPlaceholder('Search: wiping').fill('flamingo starting');
  check((await page.locator('.hit').count()) === 4, 'search finds its rules');
  const [ink, words] = await page.locator('.hit').first().evaluate((h) => [h, h.querySelector('.hit-text')].map((x) => getComputedStyle(x).color));
  check(ink === words, 'and their words are as dark as the rest, in a light theme too');
  await shot('search');
  await page.locator('.hit').first().click();
  check(await page.locator('.rule-card mark').first().isVisible(), 'and a result opens its rule');
  await page.locator('.pg-pick select').selectOption({ label: 'Pro' });
  await page.locator('.rb.table').first().waitFor();
  const [cell, near] = await page.evaluate(() => ['.rb.table', '.rb:not(.table)'].map((s) => getComputedStyle(document.querySelector(s)).color));
  check(cell === near, 'tables are as dark as the rest too');
  await side();
  await page.getByPlaceholder('Search: wiping').fill('flamingo');
  await page.locator('.link-btn', { hasText: 'in Made Up League 2027' }).waitFor();
  check(true, 'from an NXL book, search says how many it has');
  await page.reload();
  await page.locator('.rd-chapter').first().waitFor();
  check((await page.locator('.pg-pick option').allInnerTexts()).includes('Made Up League 2027'), 'it’s still there after a restart');

  await books();
  await pick('plain.pdf', plain);
  await sheet.waitFor();
  check((await sheet.innerText()).includes('split by page'), 'one with no numbers says it’s split by page');
  await sheet.getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('.lib-own', { hasText: 'plain' }).locator('.lib-book').click();
  await page.locator('.rd-chapter-head', { hasText: 'Page 2' }).waitFor();
  check(!(await page.locator('.reader .rule-num').first().isVisible()), 'and shows no numbers that aren’t the book’s');
  await shot('bypage');

  await books();
  await pick('scan.pdf', scan);
  await page.getByRole('alert').getByText('only pictures').waitFor();
  await shot('scan');
  await pick('notes.pdf', Buffer.from('not a pdf'));
  await page.getByRole('alert').getByText('isn’t a PDF').waitFor();
  check(true, 'a scan and a broken file say why they can’t be added');

  await page.getByRole('button', { name: 'Rename plain' }).click();
  await sheet.locator('input').fill('Club rules');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await page.locator('.lib-own', { hasText: 'Club rules' }).waitFor();
  await page.getByRole('button', { name: 'Delete Made Up League 2027' }).click();
  await sheet.getByRole('button', { name: 'Delete' }).click();
  await page.locator('.lib-own', { hasText: 'Made Up' }).waitFor({ state: 'detached' });
  check((await names()).join() === [...nxl, 'Club rules'].join(), 'they can be renamed and deleted');
  await page.locator('.lib-own .lib-book').click();
  await side();
  await page.locator('.rules-side .seg').nth(1).waitFor();
  await shot('saved');
  check((await page.locator('.rules-side .seg').nth(1).innerText()) === 'Saved (0)', 'a deleted book takes its bookmarks with it');
} catch (e) {
  await shot('stuck');
  check(false, e.message.split('\n').slice(0, 3).join(' '));
}
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All good');
process.exit(failures ? 1 : 0);
