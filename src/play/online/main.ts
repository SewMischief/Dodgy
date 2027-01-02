// The two-phone test page: two phones open the same link, and gunfight, a can each. It's Play with NET set, on its own address, next to the relay (relay/worker.ts).
// Nothing in Dodgy or Field Day loads this.
import '../../fonts.css';
import '../play.css';
import { fontId, uiFont } from '../../lib/font';
import { alone } from '../alone';
import { setUp } from '../kit';
import { stayOn } from './awake';
import { DUEL, SPOT } from './duel';
import { Link } from './link';
import { Match } from './match';
import type { Net } from './net';
import { IDLE, TO } from './rules';
import { MS } from './smooth';

/** Which build of the page this is. The relay turns away any other (relay/vite.config.ts). */
declare const __BUILD__: string;

const cover = document.getElementById('load')!;
const root = document.documentElement;
root.dataset.font = fontId();
root.style.setProperty('--font', uiFont());
for (const [k, v] of Object.entries(alone.colors)) root.style.setProperty(k, v);
document.querySelector<HTMLElement>('#nav .app')!.hidden = true;

const random = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');
/** Which phone this is, so it gets its seat and its score back when the page loads again. */
function phone() {
  const KEY = 'dodgy:play-test:id';
  try {
    const id = localStorage.getItem(KEY) ?? random();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return random();
  }
}

/** The page is older than the relay: load the new one, but only once, so it can't go around in circles. */
function reload() {
  const KEY = 'dodgy:play-test:old';
  if (sessionStorage.getItem(KEY) === __BUILD__) return;
  sessionStorage.setItem(KEY, __BUILD__);
  location.reload();
}

async function start(key: string) {
  let up = false;
  const link = new Link(
    { url: location.origin.replace('http', 'ws'), key, build: __BUILD__, id: phone(), visit: random() },
    { got: (l) => match.got(l, link.clock.ready ? link.clock.at(performance.now()) * MS : match.k), news: () => link.why === 'old' && reload() },
  );
  const match = new Match(link);
  const net: Net = {
    link,
    match,
    spot: SPOT,
    to: TO,
    pics: 0,
    ready() {
      up = true;
      link.want = !document.hidden;
    },
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) link.back(); // first, so it isn't ready until the clock is right again
    link.want = up && !document.hidden;
  });
  // Safari can keep a page you left, and bring it back as it was
  addEventListener('pagehide', () => link.close());
  addEventListener('pageshow', (e) => e.persisted && location.reload());
  stayOn(document, navigator.wakeLock, IDLE);
  setUp({ ...alone, fields: [DUEL] }, () => {}, () => {}, undefined, undefined, net);
  await import('../game.js');
}

const key = location.hash.slice(1);
if (key) start(key).catch(() => (cover.textContent = 'The game didn’t load. Check your connection, and open the link again.'));
else cover.textContent = 'This page needs its whole link. Open the one you were sent.';
