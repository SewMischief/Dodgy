// The game's own page (play.html). It asks the app for the field, then loads the game.
import '../fonts.css';
import './play.css';
import { separateLocalStorage } from '../field/storage';
import { DEFAULT_LIBRARY } from '../lib/library';
import { fontId, uiFont } from '../lib/font';
import { SOLO } from '../lib/solo';
import { setUp } from './kit';
import { IN_APP, type FromGame, type PlaySetup, type ToGame } from './setup';

// Field Day's saves stay apart from Dodgy's here too, as in src/field/main.tsx. Before anything reads one.
if (SOLO) separateLocalStorage();

const inApp = location.hash === IN_APP && window.parent !== window;
const tell = (play: FromGame['play'], to?: FromGame['to']) => window.parent.postMessage({ play, to } satisfies FromGame, location.origin);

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
      if (e.source === window.parent && e.origin === location.origin && e.data?.play === 'setup') done(e.data.setup);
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
  setUp(s, (to) => tell('close', to as FromGame['to']), (up) => tell(up ? 'open' : 'failed'));
  if (!inApp) document.querySelector<HTMLElement>('#nav .app')!.hidden = true;
  await import('./game.js');
})().catch(() => {
  // It couldn't load. The app puts a Close over this (PlayGame.tsx), so nobody is stuck here.
  const load = document.getElementById('load');
  if (load) load.textContent = 'The game didn’t load.';
  tell('failed');
});
