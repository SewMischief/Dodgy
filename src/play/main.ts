// The game's own page (play.html). It asks the app for the field, then loads the game.
import '../fonts.css';
import './play.css';
import { separateLocalStorage } from '../field/storage';
import { DEFAULT_LIBRARY } from '../lib/library';
import { fontId, uiFont } from '../lib/font';
import { SOLO } from '../lib/solo';
import { setUp, taught } from './kit';
import { IN_APP, type FromGame, type GoTo, type PlaySetup, type ToGame } from './setup';

// Field Day's saves stay apart from Dodgy's here too, as in src/field/main.tsx. Before anything reads one.
if (SOLO) separateLocalStorage();

const inApp = location.hash === IN_APP && window.parent !== window;
const say = (m: FromGame) => window.parent.postMessage(m, location.origin);
const tell = (play: 'ready' | 'open' | 'failed' | 'close', to?: GoTo) => say({ play, to });

/** On its own (no app around it): the built-in fields in Lodge by day. */
const alone: PlaySetup = {
  fields: [],
  library: DEFAULT_LIBRARY,
  // The same rule as index.html.
  phone: Math.min(screen.width, screen.height) < 600,
  look: 'lodgeday',
  colors: {
    '--bg': '#f3ede1', '--panel': '#fbf7ef', '--panel-2': '#efe7d8', '--line': '#e2d8c6', '--text': '#2e261d', '--muted': '#6f6150',
    '--accent': '#3f5a49', '--primary-bg': '#3f5a49', '--primary-text': '#fff', '--danger': '#b3261e', '--input-bg': '#fffdf8', '--lday-on': '#e2e9dc',
  },
};

const fromApp = () =>
  new Promise<PlaySetup>((done) => {
    addEventListener('message', (e: MessageEvent<ToGame>) => {
      if (e.source !== window.parent || e.origin !== location.origin) return;
      if (e.data?.play === 'setup') done(e.data.setup);
      if (e.data?.play === 'taught') taught(e.data.layout, e.data.taught, e.data.ours, e.data.go);
    });
    tell('ready');
  });

// The 3D part and the players start coming in now, while the app gets the field ready.
import('./model').catch(() => {}); // the game asks for it again

void (async () => {
  const s = inApp ? await fromApp() : alone;
  const root = document.documentElement;
  root.dataset.font = fontId();
  root.style.setProperty('--font', uiFont());
  for (const [k, v] of Object.entries(s.colors)) root.style.setProperty(k, v);
  setUp(s, (to) => tell('close', to as GoTo), (up) => tell(up ? 'open' : 'failed'), s.taught && ((layout, open) => say({ play: 'teach', layout, ...open })), { shot: (shot) => say({ play: 'shot', shot }), slide: (slide) => say({ play: 'slide', slide }) });
  if (!inApp) document.querySelector<HTMLElement>('#nav .app')!.hidden = true;
  await import('./game.js');
})().catch(() => {
  // It couldn't load. The app puts a Close over this (PlayGame.tsx), so nobody is stuck here.
  const load = document.getElementById('load');
  if (load) load.textContent = 'The game didn’t load.';
  tell('failed');
});
