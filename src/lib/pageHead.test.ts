import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// Goldy (Dec 26): "These menus suck, and don't look like the rest of dodgy", "Check EVERY page".
const src = new URL('../', import.meta.url);
const read = (f: string) => readFileSync(new URL(f, src), 'utf8');
const css = read('styles.css') + read('track/track.css') + read('track/rosters.css') + read('rules/rules.css');
const pages = ['archive', 'components', 'library', 'review', 'sandbox', 'track']
  .flatMap((d) => readdirSync(new URL(d + '/', src)).filter((f) => f.endsWith('.tsx')).map((f) => `${d}/${f}`))
  // Fields' Build, Walk, and Plan have the logo menu only, and no header.
  .filter((f) => !/\/(Editor|View3D|PageTools|HomeButton)\.tsx$/.test(f));

test('every page has the one header: no page makes its own bar, or its own Back, Home, or Theme button', () => {
  for (const f of pages) assert.doesNotMatch(read(f), /className="(topbar"|home-head|menu-head|ro-head|tour-phone-head)|<PageTools|<HomeButton|<button className="btn"[^>]*>‹ /, f);
  for (const f of ['archive/ArchiveScreen', 'components/EventScreen', 'components/Home', 'components/LayoutsScreen', 'components/LibraryScreen', 'components/ProfileScreen', 'components/RulesScreen', 'components/TeamScreen', 'library/LibraryHome', 'review/ReviewHome', 'sandbox/SandboxScreen', 'track/BreakoutEditor', 'track/RostersScreen', 'track/StatsScreen', 'track/TeamProfile', 'track/TeamsScreen', 'track/TournamentScreen', 'track/TrackHome'])
    assert.match(read(f + '.tsx'), /<PageHead\b/, f);
});

test('menu items and buttons use line icons, not emoji', () => {
  for (const f of pages) assert.doesNotMatch(read(f), /(<button[^\n]*>|label: ['"`])(💾|📥|📷|📋|📚|📅|🔍|📤|📎|📲|🛡|⚡|✏️ Event|☰|▦|⧉|⎘)/u, f);
});

test('a pop-up stays below the phone’s clock and above its home bar', () => {
  assert.match(css, /\.sheet-backdrop \{ padding: calc\(var\(--safe-top\) \+ 12px\) 20px calc\(var\(--safe-bottom\) \+ 12px\); \}/);
  assert.match(css, /html \.sheet:not\(\.in-menu\) \{ max-height: calc\(100dvh - var\(--safe-top\) - var\(--safe-bottom\) - 24px\); \}/);
});

test('Brackets: how many teams sits right after the name, so it can’t land on Delete', () => {
  assert.match(css, /\.fm-fold b > small \{ display: inline;/);
  assert.match(read('track/RostersScreen.tsx'), /<b>\s*\{b\.name\} <small>/);
});

test('Match menu: the Timeouts label has its own line, above both teams’ buttons', () => {
  assert.match(read('track/MatchScreen.tsx'), /menu-row menu-stack/);
  assert.match(css, /\.menu-stack \{ flex-direction: column;/);
});

test('bunker sizes: the Library page’s columns don’t squeeze the cards', () => {
  assert.doesNotMatch(css, /^\.lib-body \{[^}]*grid-template-columns/m);
});

test('the guide lists the whole page, not only the menu it was opened from, and the menu steps aside for the walk-through', () => {
  const guide = read('components/GuideSheet.tsx');
  assert.match(guide, /if \(top\.closest\(MENU\)\) continue;/);
  assert.match(css, /body\.tour-page :is\(\.fm-backdrop, \.fm-bar, \.dm-bubble\) \{ visibility: hidden; \}/);
});

test('nothing sends you to what Home no longer has: its tile, or a default layout in its menu', () => {
  for (const f of pages) assert.doesNotMatch(read(f), /Home tile|sixth tile|default layout in Home/, f);
  assert.doesNotMatch(read('lib/guide.ts'), /Home tile|sixth tile/);
});
