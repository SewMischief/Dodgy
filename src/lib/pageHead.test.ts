import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// Goldy (Dec 26): "These menus suck, and don't look like the rest of dodgy", "Check EVERY page".
const src = new URL('../', import.meta.url);
const read = (f: string) => readFileSync(new URL(f, src), 'utf8');
const css = read('styles.css') + read('track/track.css') + read('track/rosters.css') + read('rules/rules.css');
const pages = ['archive', 'components', 'library', 'review', 'sandbox', 'track']
  .flatMap((d) => readdirSync(new URL(d + '/', src)).filter((f) => f.endsWith('.tsx')).map((f) => `${d}/${f}`));

test('every page has the one header: no page makes its own bar, or its own Back, Home, or Theme button', () => {
  for (const f of pages) assert.doesNotMatch(read(f), /className="(topbar"|home-head|menu-head|ro-head|tour-phone-head)|<PageTools|<HomeButton|<button className="btn"[^>]*>‹ /, f);
  for (const f of ['archive/ArchiveScreen', 'components/EventScreen', 'components/Home', 'components/LayoutsScreen', 'components/LibraryScreen', 'components/ProfileScreen', 'components/RulesScreen', 'components/TeamScreen', 'library/LibraryHome', 'review/ReviewHome', 'sandbox/SandboxScreen', 'track/BreakoutEditor', 'track/RostersScreen', 'track/StatsScreen', 'track/TeamProfile', 'track/TeamsScreen', 'track/TournamentScreen', 'track/TrackHome'])
    assert.match(read(f + '.tsx'), /<PageHead\b/, f);
});

test('menu items and buttons use line icons, not emoji', () => {
  for (const f of [...pages, 'watch/WatchApp.tsx', 'watch/QrSend.tsx', 'lib/look.ts', 'play/game.js']) {
    const code = read(f).replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
    assert.doesNotMatch(code, /[\u{1F300}-\u{1FAFF}\u{2600}\u{2696}\u{26A0}\u{270F}]/u, f);
  }
  // On the field, the game still draws an arrow to say which way to run.
  assert.doesNotMatch(read('play/game.js'), /[\u22ef\u2300-\u23ff\u25a0-\u27bf\u2630]/u);
});

test('a pop-up stays below the phone’s clock and above its home bar', () => {
  assert.match(css, /\.sheet-backdrop \{ padding: calc\(var\(--safe-top\) \+ 12px\) 20px calc\(var\(--safe-bottom\) \+ 12px\); \}/);
  assert.match(css, /html \.sheet:not\(\.in-menu\) \{ max-height: calc\(100dvh - var\(--safe-top\) - var\(--safe-bottom\) - 24px\); \}/);
});

test('Brackets: how many teams sits right after the name, so it can’t land on Delete', () => {
  assert.match(css, /\.fm-fold b > small \{ display: inline;/);
  assert.match(read('track/RostersScreen.tsx'), /<b>\s*\{b\.name\} <small>/);
});

test('Match menu: the Timeouts buttons show logos, not names, so they fit beside the label', () => {
  assert.match(read('track/MatchScreen.tsx'), /<TeamLogo name=\{teamOf\(k\)\?\.name \?\? ''\} size=\{24\} \/> <b>\{timeouts\(k\)\}<\/b>/);
});

test('bunker sizes: the Library page’s columns don’t squeeze the cards', () => {
  assert.doesNotMatch(css, /^\.lib-body \{[^}]*grid-template-columns/m);
});

test('the guide lists the whole page, not only the menu it was opened from, and the menu steps aside for the walk-through', () => {
  const guide = read('components/GuideSheet.tsx');
  assert.match(guide, /if \(top\.closest\(MENU\)\) continue;/);
  assert.match(css, /body\.tour-page :is\(\.fm-backdrop, \.fm-bar, \.dm-bubble\) \{ visibility: hidden; \}/);
});

// Goldy (Dec 26): "Menu.  Again", "check every fucking page": Play, a match, and the guide had been missed.
test('a match’s menu has Home, its section’s pages, and the way back up, and no boxed Back or ✕ of its own', () => {
  const menu = read('components/DodgyMenu.tsx');
  const drop = menu.slice(menu.indexOf('export function MenuDrop'), menu.indexOf('/** What the page itself can do'));
  assert.match(drop, /<HomeBubble/);
  assert.match(drop, /<Bubbles list=\{nav\.tabs\}/);
  assert.match(drop, /<PageUp to=\{up\.to\}/);
  assert.doesNotMatch(drop, /✕/);
  assert.doesNotMatch(read('track/MatchScreen.tsx'), /aria-label="Back">‹/);
});

test('the guide is a page of the menu', () => {
  assert.match(read('components/GuideSheet.tsx'), /<MenuPage title="Guide"/);
});

test('⋯ on a layout opens the same pop-up as every other list', () => {
  assert.doesNotMatch(read('components/LayoutsScreen.tsx'), /className="layout-menu/);
});

test('the field menu’s pop-ups open inside it: Rename, Save or send, Delete, Notes, and Details', () => {
  const menu = read('sandbox/FieldMenu.tsx');
  assert.match(menu, /onClick=\{onRename\}/);
  assert.match(menu, /onClick=\{onSend\}/);
  assert.match(menu, /onClick=\{onRemove\.ask\}/);
  assert.equal(read('components/Editor.tsx').match(/setMenu\('(notes|event)'\), page: true/g)?.length, 2);
});

test('Play: Quit, Settings, and View are round buttons beside the logo, not rows in Pause', () => {
  const game = read('play/game.js');
  assert.match(game, /\[\['menu','quit','Quit'\],\['settings','settings','Settings'\],\['view','view','View'\]\]/);
  assert.match(read('../play.html'), /<nav id="nav"[\s\S]*class="game"/);
});

test('nothing sends you to what Home no longer has: its tile, or a default layout in its menu', () => {
  for (const f of pages) assert.doesNotMatch(read(f), /Home tile|sixth tile|default layout in Home/, f);
  assert.doesNotMatch(read('lib/guide.ts'), /Home tile|sixth tile/);
});

// Dodgy's second look (Dec 26) found typed symbols left in buttons, and a slideshow with a ☰ of its own.
test('no typed symbols stand in for icons anywhere on screen', () => {
  const dir = new URL('../', import.meta.url);
  const files = [...readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(tsx|css)$/.test(f)), 'lib/guide.ts'];
  for (const f of files) {
    const code = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, '');
    assert.doesNotMatch(code, /[\u2190-\u21ff\u22ef\u2300-\u23ff\u25a0-\u27bf\u2900-\u297f\u2b00-\u2bff\u2630\uff0b]|>×<|\p{Extended_Pictographic}\ufe0f/u, f);
  }
});

test('the physics slideshow’s menu is the logo’s, like every page’s', () => {
  const deck = read('library/DeckPage.tsx');
  assert.match(deck, /<DodgyButton/);
  assert.match(deck, /<MenuDrop[^>]*to: 'Physics deck'/);
});

test('a field opened from another page has the way back to it in its menu', () => {
  assert.match(read('sandbox/FieldMenu.tsx'), /\{up && <PageUp/);
});

test('typing or checking notes on the game takes Game over’s place in the menu, so there is one Back, not two', () => {
  assert.match(read('track/MatchScreen.tsx'), /overOpen && generalNote !== 'match' && !\(talkOpen && talks\[0\]\) && \(\s*<Sheet title="Game over"/);
});
