// Plan B step 9: text size and fit on every page (run after `npm run build`):
//   node scripts/e2e/textsize.mjs [--device="iPhone 15"] [--report]
// Opens each mode and each of its pages, plus Library, Fields, Rules, and Profile, and checks:
//   - no words show smaller than MIN_PX on screen (font size times the page's zoom),
//   - no text box is smaller than 16 px (iPhone and iPad Safari zoom the page into one when it's tapped),
//   - nothing sticks out past the right edge of the screen, except inside a strip that scrolls sideways.
// --report lists every problem; without it, only the counts.
import { chromium, devices, openMode, openPage, pickWorldCup, openSettings, sectionPages, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const report = process.argv.includes('--report');
const MIN_PX = 11;
// Rows meant to scroll sideways (the event cards, chip rows).
const STRIP_CLASSES = ['ev-strip', 'sc-sunday', 'table-scroll'];
const MODES = ['Prep', 'Live', 'Review'];
const PLACES = [...MODES, 'Library', 'Fields', 'Rules', 'Profile'];
// Pages a level or two down, as [name, place, ...taps]. A tap that finds nothing fails the page.
const DEEP = [
  ['Event page', 'Prep', 'tab:Events', 'text:Open the event'],
  ['Layout editor', 'Prep', 'tab:Events', 'css:.ev-ltools button'],
  ['Team page › Scouting', 'Prep', 'tab:Teams', 'css:.tp-card', 'text:Scouting'],
  ['Team page › Info', 'Prep', 'tab:Teams', 'css:.tp-card', 'text:Info'],
  ['Player page', 'Prep', 'tab:Teams', 'css:.tp-card', 'text:Info', 'css:.tp-player'],
  ['A tournament', 'Live', 'tab:Scout', 'css:.now-card'],
  ['Tracking a game', 'Live', 'tab:Scout', 'css:.now-card', 'css:.match-open'],
  ...['Teams', 'Results', 'Schedule', 'Players', 'Team', 'Heat maps', 'Replay', 'Combine staff logs', 'Export'].map((t) => [`Stats › ${t}`, 'Review', 'tab:Stats', `stat:${t}`]),
  ['Library › Bunker kits', 'Library', 'text:Bunker kits'],
  ['Library › Field layouts', 'Library', 'text:Field layouts'],
  ['Library › History', 'Library', 'text:History'],
  ['Library › Staff', 'Library', 'text:Staff'],
  ['Library › Templates', 'Library', 'text:Templates'],
];

const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPad Pro 11')], serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(server.url);
await page.waitForSelector('.app-shell');

const audit = (minPx) =>
  page.evaluate(({ minPx, STRIP_CLASSES }) => {
    const k = window.visualViewport?.scale ?? 1;
    const W = document.documentElement.clientWidth;
    const shown = (el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return null;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || +s.opacity === 0) return null;
      return r;
    };
    const small = new Map();
    const walker = document.createTreeWalker(document.querySelector('.app-shell') ?? document.body, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const text = t.textContent.trim();
      if (!text || !t.parentElement) continue;
      const el = t.parentElement;
      if (el.closest('svg, canvas, [aria-hidden=true]')) continue;
      const r = shown(el);
      if (!r || r.bottom < 0 || r.top > innerHeight) continue;
      const px = parseFloat(getComputedStyle(el).fontSize) * k;
      if (px < minPx - 0.05) small.set(el.className + ' "' + text.slice(0, 30) + '"', +px.toFixed(1));
    }
    const inputs = [...document.querySelectorAll('.app-shell input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]), .app-shell textarea, .app-shell select')]
      .filter(shown)
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => (el.className || el.tagName) + ' ' + getComputedStyle(el).fontSize);
    // Strips meant to scroll sideways. Anything else that is wider than its box sticks out or gets cut off.
    const STRIPS = STRIP_CLASSES;
    const isStrip = (n) => STRIPS.some((c) => n.classList.contains(c));
    const wide = [];
    for (const el of document.querySelectorAll('.app-shell, .app-shell *')) {
      if (el.closest('svg, canvas, .field-wrap, .view3d') || el.matches('input, textarea, select') || isStrip(el) || !shown(el)) continue;
      const s = getComputedStyle(el);
      if (s.position === 'fixed') continue;
      const over = el.scrollWidth - el.clientWidth;
      const r = el.getBoundingClientRect();
      const ownText = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      if (over > 2 && s.textOverflow !== 'ellipsis' && (s.overflowX !== 'visible' || ownText || el === document.querySelector('.app-shell'))) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${ownText && s.overflowX === "visible" ? `"${el.textContent.trim().slice(0, 24)}" runs ${over} px past its box` : "scrolls " + over + " px sideways"}`);
      else if (r.right > W + 1 && r.left < W && !el.parentElement?.closest(STRIPS.map((c) => '.' + c).join(',')) && !(el.parentElement && el.parentElement.getBoundingClientRect().right > W + 1)) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} sticks out ${Math.round(r.right - W)} px`);
    }
    return { k, small: [...small], inputs: [...new Set(inputs)], wide: [...new Set(wide)].slice(0, 12) };
  }, { minPx, STRIP_CLASSES });

const go = async (label) => {
  if (label !== 'Fields') return MODES.includes(label) ? openMode(page, label) : openSettings(page, label);
  // All fields has no button in App settings since v3.61.
  await page.evaluate(() => localStorage.setItem('dodgy:place', '{"name":"sandbox","open":"shelf"}'));
  await page.reload();
};

/** One tap: "text:Open the event" taps the first button whose words start that way, "css:.tp-card" the first match. */
const tap = (step) =>
  step.startsWith('tab:') ? openPage(page, step.slice(4)).then(() => true, () => false) : page
    .waitForFunction((step) => {
      const i = step.indexOf(':');
      const [k, v] = [step.slice(0, i), step.slice(i + 1)];
      const menu = k === 'stat' && document.querySelector('.st-bar select');
      if (menu && menu.offsetWidth) {
        const o = [...menu.options].find((x) => x.text.startsWith(v));
        if (o) (menu.value = o.value), menu.dispatchEvent(new Event('change', { bubbles: true }));
        return !!o;
      }
      const el =
        k === 'text' || k === 'stat' ? [...document.querySelectorAll('button, a, summary')].find((x) => x.textContent.trim().startsWith(v) && x.getBoundingClientRect().width)
        : document.querySelector(v);
      el?.click();
      return !!el;
    }, step, { timeout: 4000 })
    .then(() => true, () => false);

let bad = 0;
const seen = new Set();
for (const place of PLACES) {
  await go(place);
  await page.waitForTimeout(600);
  const tabs = MODES.includes(place) ? (await sectionPages(page)).names : [];
  for (const tab of tabs.length ? tabs : ['']) {
    if (tab) {
      await openPage(page, tab);
      await page.waitForTimeout(600);
    }
    const name = tab ? `${place} › ${tab}` : place;
    if (seen.has(name)) continue;
    seen.add(name);
    const a = await audit(MIN_PX);
    const n = a.small.length + a.inputs.length + a.wide.length;
    bad += n;
    console.log(`${n ? 'FAIL' : 'PASS'}: ${name}${n ? `: ${a.small.length} small, ${a.inputs.length} text boxes under 16 px, ${a.wide.length} too wide` : ''}`);
    if (report && n) {
      for (const [w, px] of a.small) console.log(`    small ${px} px: ${w}`);
      for (const w of a.inputs) console.log(`    text box: ${w}`);
      for (const w of a.wide) console.log(`    wide: ${w}`);
    }
  }
}
await pickWorldCup(page);
for (const [name, place, ...taps] of DEEP) {
  // Start each from a fresh open, without the saved place reopening the last page.
  await page.evaluate(() => (localStorage.removeItem('dodgy:place'), localStorage.removeItem('dodgy:build:teams'), sessionStorage.clear()));
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await go(place);
  await page.waitForTimeout(500);
  let missed = '';
  for (const t of taps) {
    if (!(await tap(t))) missed ||= t;
    await page.waitForTimeout(600);
  }
  if (missed) {
    bad++;
    console.log(`FAIL: ${name}: nothing to tap for ${missed}`);
    continue;
  }
  const a = await audit(MIN_PX);
  const n = a.small.length + a.inputs.length + a.wide.length;
  bad += n;
  console.log(`${n ? 'FAIL' : 'PASS'}: ${name}${n ? `: ${a.small.length} small, ${a.inputs.length} text boxes under 16 px, ${a.wide.length} too wide` : ''}`);
  if (report && n) {
    for (const [w, px] of a.small) console.log(`    small ${px} px: ${w}`);
    for (const w of a.inputs) console.log(`    text box: ${w}`);
    for (const w of a.wide) console.log(`    wide: ${w}`);
  }
}
if (errors.length) console.log('FAIL: page errors: ' + errors[0]);
await browser.close();
server.close();
process.exitCode = bad || errors.length ? 1 : 0;
