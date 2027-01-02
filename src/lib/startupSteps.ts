// Everything Dodgy does once as it opens, in order (run by src/lib/startup.ts). Each step loads its own code
// only when it has to run, so a normal launch loads none of it.
import { DEFAULT_LIBRARY } from './library';
import { themePick, toLodgeDay } from './look';
import { OLD_THEME } from './renames';
import { hasFlag, withFlags, type StartupStep } from './startup';
import type { BunkerType } from './types';

/** The starter tournaments that the move to events sorts. */
const STARTERS = ['worldcup-2021', 'worldcup-2021-tour', 'worldcup-2026-tour', 'worldcup-2026-divisions'];

/** How many times Goldy's true layouts (trueLayouts.ts) have changed. Raise it with each new one, so every device gets it once. */
export const TRUE_LAYOUTS = 5;

/** Drops sizes typed on this device for these bunkers, keeping their names. */
const measuredSizes = (library: BunkerType[], ids: string[]): BunkerType[] =>
  library.map((t) => (t.edited && ids.includes(t.id) ? { ...DEFAULT_LIBRARY.find((d) => d.id === t.id)!, name: t.name } : t));

export const STARTUP_STEPS: StartupStep[] = [
  // A layout picked as Home's background is the default layout now (Goldy, Dec 22).
  { label: 'Keeping your Home layout', once: 'default-layout', run: async () => (await import('./homeBg')).moveBgLayout() },
  // A ready-made World Cup layout (rebuilt Dec 11 from the official chart).
  { label: 'Adding the World Cup layout', once: 'worldcup-2021', run: async () => (await import('./seed')).seedWorldCup() },
  // Test case: the 2021 World Cup Pro tournament with all 20 rosters, brackets, and results.
  { label: 'Adding World Cup 2021', once: 'worldcup-2021-tour', run: async () => (await import('../track/seedWorldCup2021')).seedWorldCup2021() },
  // Test case: the 2026 World Cup Pro tournament with all 24 rosters, brackets, and Sunday results.
  { label: 'Adding World Cup 2026', once: 'worldcup-2026-tour', run: async () => (await import('../track/seedWorldCup2026')).seedWorldCup2026() },
  // The 2026 World Cup's other X-Ball divisions (WNXL Pro, Semi-Pro, D2) and every score.
  { label: 'Adding the World Cup 2026 divisions', once: 'worldcup-2026-divisions', run: async () => (await import('../track/seedWorldCupDivisions')).seedWorldCupDivisions() },
  // The 2026 World Cup layout, traced from the NXL map, and sets 1 and 2 of the Sunday wild card, logged from the
  // broadcast (Goldy, Dec 12-13). Runs once per version; matches nobody has added points to get the newest points.
  {
    label: 'Adding the World Cup 2026 broadcast points',
    once: 'worldcup-2026-broadcast-v3',
    after: ['worldcup-2026-tour'],
    run: async ({ settings }) => {
      const wc = await import('../track/seedWorldCup2026');
      const old = ['worldcup-2026-broadcast', 'worldcup-2026-broadcast-set2'];
      if (!old.some((f) => hasFlag(settings, f))) await wc.fillWorldCup2026Layout();
      await wc.nameWorldCup2026Bunkers();
      await (await import('../track/seedWorldCup2026Points')).seedWorldCup2026Points();
      return { settings: withFlags(settings, [], old) };
    },
  },
  // Those matches show the day they were played, not the day Dodgy first opened here (Dec 25).
  { label: 'Dating the World Cup 2026 matches', once: 'worldcup-2026-played-day', after: ['worldcup-2026-broadcast-v3'], run: async () => (await import('../track/seedWorldCup2026Points')).dateWorldCup2026Broadcast() },
  // Jersey numbers and positions for the 2026 World Cup Pro rosters, from Pro Paintball DB (Dec 12; blanks only).
  { label: 'Adding World Cup 2026 player numbers', once: 'worldcup-2026-ppdb', after: ['worldcup-2026-tour'], run: async () => (await import('../track/seedWorldCup2026Info')).addWorldCup2026PlayerInfo() },
  // Goldy's Jungle Cats scouting: roster numbers and positions, player notes, and Cincy team notes (Dec 12).
  { label: 'Adding the Jungle Cats scouting', once: 'jungle-cats-scouting', after: ['worldcup-2026-tour'], run: async () => (await import('../track/seedJungleCats')).addJungleCatsScouting() },
  // Headshots of the Jungle Cats players, from Goldy's slides (Dec 13; keeps photos already picked).
  { label: 'Adding the Jungle Cats photos', once: 'jungle-cats-photos', extra: true, after: ['worldcup-2026-tour'], run: async () => (await import('../track/seedJungleCats')).addJungleCatsPhotos() },
  // The World Cup 2026 Doritos, refitted to the NXL map after the Doritos were resized (Goldy, Dec 12).
  { label: 'Refitting the World Cup 2026 Doritos', once: 'worldcup-2026-doritos-fit', after: ['worldcup-2026-tour'], run: async () => (await import('../track/seedWorldCup2026')).fitWorldCup2026Doritos() },
  // The World Cup 2026 Center wedge lies down, long side across the field (Goldy's pick C, Dec 20). Copies nobody changed.
  { label: 'Laying the World Cup 2026 center wedge down', once: 'worldcup-2026-center-wedge', after: ['worldcup-2026-tour'], run: async () => (await import('../track/seedWorldCup2026')).layWorldCup2026CenterWedge() },
  // One World Cup 2026 in Dodgy and Field Day: Goldy's own build (Goldy, Dec 24). Bunkers nobody moved; names and plans stay.
  { label: 'Matching World Cup 2026 to Field Day', once: 'worldcup-2026-goldy-build', after: ['worldcup-2026-doritos-fit', 'worldcup-2026-center-wedge'], run: async () => (await import('../track/seedWorldCup2026')).matchWorldCup2026() },
  // Scores for the 2021 World Cup tournament, so they show in Stats › Results.
  { label: 'Adding the World Cup 2021 scores', once: 'worldcup-2021-games', after: ['worldcup-2021-tour'], run: async () => (await import('../track/seedWorldCup2021')).addWorldCup2021Games() },
  // Goldy (Dec 12): the pin is 3 ft across for everyone. A pin size typed on this device before then is dropped.
  {
    label: 'Setting the pin to 3 ft',
    once: 'pin-3ft',
    run: ({ library }) => ({ library: library.map((t) => (t.id === 'pin' && t.edited ? { ...DEFAULT_LIBRARY.find((d) => d.id === 'pin')!, name: t.name } : t)) }),
  },
  // Goldy's measured sizes (Dec 22) win over sizes typed on this device before then.
  {
    label: 'Setting the measured bunker sizes',
    once: 'sizes-dec22',
    after: ['pin-3ft'],
    run: ({ library }) => ({ library: measuredSizes(library, ['brick', 'miniwall', 'pin', 'giantwedge', 'giantbrick', 'temple', 'maya', 'snake', 'clover']) }),
  },
  // Later that night: both wedges and the big Dorito.
  {
    label: 'Setting the wedge and Dorito sizes',
    once: 'sizes-dec22-wedges',
    after: ['sizes-dec22'],
    run: ({ library }) => ({ library: measuredSizes(library, ['giantwedge', 'wedge', 'dorito']) }),
  },
  // The big Dorito is 7 ft at the tip (Goldy, Dec 29).
  {
    label: 'Setting the Dorito to 7 ft',
    once: 'dorito-7ft',
    after: ['sizes-dec22-wedges'],
    run: ({ library }) => ({ library: measuredSizes(library, ['dorito']) }),
  },
  // The mini wedge is a foot longer front to back (Goldy, Jan 1). It was 3.5 ft since Dec 11, so any other length was typed
  // by hand, and stays. Only the length changes.
  {
    label: 'Setting the mini wedge to 4 ft 6 in',
    once: 'mini-wedge-4ft6',
    after: ['sizes-dec22-wedges'],
    run: ({ library }) => ({ library: library.map((t) => (t.id === 'wedge' && t.edited && t.length === 3.5 ? { ...t, length: 4.5 } : t)) }),
  },
  // Retired themes, quick to check every launch: a saved old theme (Standard, Linen, Blaze, and older names, retired
  // Dec 11 and Dec 20) switches to its new one (src/lib/renames.ts) with that theme's bunker colors.
  {
    label: 'Updating the theme',
    run: ({ settings: s }) => {
      const v = s.viewStyle as string | undefined;
      if (!v || !(v in OLD_THEME)) return { settings: s };
      return { settings: { ...s, ...themePick(v, s) } };
    },
  },
  // Lodge day (Goldy's pick J, Dec 16: "Make it so"): everyone moves to the new look once; Theme can still change it.
  {
    label: 'Switching to Lodge day',
    once: 'look-lodgeday',
    run: ({ settings }) => ({ settings: toLodgeDay(settings) }),
  },
  // The move to events (docs/restructure-plan.md, section 7), after the starter data. Your profile › Undo a data move
  // takes it back out (and keeps it out with events-v1-off) or lets it run again.
  {
    label: 'Sorting layouts into events',
    once: 'events-v1',
    after: STARTERS,
    when: (s) => !hasFlag(s, 'events-v1-off'),
    run: async () => void (await (await import('../events/migrate')).moveToEvents()),
  },
  // The Library (Phase 3): one team list from every Pro tournament. Undo lives on Your profile too.
  {
    label: 'Building the Library',
    once: 'library-v1',
    after: ['events-v1'],
    when: (s) => !hasFlag(s, 'library-v1-off'),
    run: async () => void (await (await import('../library/migrate')).buildLibrary()),
  },
  // World Cup 2025: Pro tournament, a closed event, and its teams in the Library.
  { label: 'Adding World Cup 2025', once: 'worldcup-2025', after: ['library-v1'], run: async () => (await import('../library/seed2025')).addWorldCup2025() },
  // World Cup 2026 Semi-Pro and WNXL teams.
  { label: 'Adding the Semi-Pro and WNXL teams', once: 'library-wc26-divs', after: ['library-v1'], run: async () => void (await (await import('../library/seedDivisions2026')).addDivisions2026()) },
  // Plan B step 4: permanent IDs for teams and players, after the Library is whole. Never while an event is Live:
  // it waits for the next launch with nothing Live. Your profile › Undo a data move takes it back out.
  {
    label: 'Giving teams and players permanent IDs',
    after: ['library-v1', 'worldcup-2025', 'library-wc26-divs'],
    when: (s) => !hasFlag(s, 'ids-v1') && !hasFlag(s, 'ids-v1-off'),
    run: async ({ settings }) => {
      if (await (await import('../events/store')).liveEvent()) return;
      await (await import('./idMoveRun')).moveIds();
      return { settings: withFlags(settings, ['ids-v1']) };
    },
  },
  // The 2026 NXL layouts: Tampa Bay, Mid-Atlantic, Midwest, Europe, and Lonestar.
  {
    label: 'Adding the 2026 NXL layouts',
    once: 'nxl-2026-layouts',
    run: async ({ settings }) => (await import('./seedNxl2026')).seedNxl2026(hasFlag(settings, 'events-v1')),
  },
  // The European Championships (Goldy, Jan 1), on a device that got the others before it was built.
  {
    label: 'Adding the European Championships layout',
    once: 'nxl-2026-europe',
    after: ['nxl-2026-layouts'],
    run: async ({ settings }) => (await import('./seedNxl2026')).seedNxl2026(hasFlag(settings, 'events-v1'), 'nxl-2026-european-championships'),
  },
  // The Hormesis 1v1 layout (Goldy, Jan 1, 2027: "add that in too").
  { label: 'Adding the Hormesis 1v1 layout', once: 'hormesis-1v1-2023', run: async () => (await import('./duelLayouts')).addDuelLayouts() },
  // Closing a tournament keeps its layouts in Fields now (Goldy, Dec 28): the ones closed before come back too.
  { label: 'Bringing back closed tournaments’ layouts', once: 'closed-layouts-out', run: async () => (await import('../archive/store')).closedLayoutsOut() },
  // Goldy's true 2026 NXL layouts, on copies whose bunkers nobody changed. Breakouts and lanes stay at their bunkers. After
  // the closed tournaments' layouts are back, or theirs would be missed.
  {
    label: 'Updating the 2026 NXL layouts',
    once: `true-layouts-${TRUE_LAYOUTS}`,
    after: ['nxl-2026-layouts', 'worldcup-2026-goldy-build', 'closed-layouts-out'],
    when: () => TRUE_LAYOUTS > 0,
    run: async ({ library }) => (await import('./trueLayoutsStep')).trueLayouts(library),
  },
];
