// Section icons (Dec 23): Home's five buttons and the Dodgy menu, on an upright iPhone. Screenshots to /tmp/icons-shot/.
import { mkdirSync } from 'node:fs';
import { chromium, devices, serveDist } from './serve.mjs';

const out = '/tmp/icons-shot/';
mkdirSync(out, { recursive: true });
const { url, close } = await serveDist();
const b = await chromium.launch();
const p = await b.newPage({ ...devices['iPhone 13'] });
await p.goto(url);
await p.waitForSelector('.start-mode-field');
for (const k of ['field', 'plan', 'scout', 'review', 'team']) if (!(await p.$(`.start-mode-${k} svg`))) throw new Error('no icon on ' + k);
await p.screenshot({ path: out + 'home.png' });
await p.locator('.dm-btn:visible').first().click();
await p.waitForTimeout(400);
await p.screenshot({ path: out + 'menu.png' });
await b.close();
close();
console.log('icons ok');
