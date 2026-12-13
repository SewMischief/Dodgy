import { lazy, Suspense, useEffect, useState } from 'react';
import type { BunkerType, Settings, ViewStyle } from './lib/types';
import { DEFAULT_SETTINGS } from './lib/types';
import { DEFAULT_LIBRARY, setPalette } from './lib/library';
import { lookById, setLook } from './lib/look';
import { ThemeContext } from './components/PageTools';
import { seedWorldCup } from './lib/seed';
import { loadLibrary, loadSettings, requestPersistence, saveLibrary, saveSettings } from './lib/store';
import Home, { type Section } from './components/Home';
import { savedTrackScreen, type TrackScreen } from './track/screen';
import { GoHomeContext } from './components/HomeButton';
import SideRail, { type RailKey } from './components/SideRail';
import { upgradeScreen } from './lib/renames';
import { DEFAULT_SHORTCUTS, liveEvent } from './events/store';
import type { DodgyEvent } from './events/types';

// Read before the app writes its first screen: empty means the app started fresh (not a reload).
const START_LAST = sessionStorage.getItem('dodgy:lastScreen');

// Each section loads when it's first opened, so the app starts quicker.
const LayoutsScreen = lazy(() => import('./components/LayoutsScreen'));
const Editor = lazy(() => import('./components/Editor'));
const LibraryScreen = lazy(() => import('./components/LibraryScreen'));
const RulesScreen = lazy(() => import('./components/RulesScreen'));
const RostersScreen = lazy(() => import('./track/RostersScreen'));
const TeamsScreen = lazy(() => import('./track/TeamsScreen'));
const HomeTileScreen = lazy(() => import('./components/HomeTile'));
const TrackApp = lazy(() => import('./track/TrackApp'));
const EventScreen = lazy(() => import('./components/EventScreen'));
const SandboxScreen = lazy(() => import('./sandbox/SandboxScreen'));
const LibraryHome = lazy(() => import('./library/LibraryHome'));
const ArchiveScreen = lazy(() => import('./archive/ArchiveScreen'));
const ProfileScreen = lazy(() => import('./components/ProfileScreen'));

type Screen =
  | { name: 'home' }
  | { name: 'layouts'; mode: 'build' | 'plan' | 'review' }
  | { name: 'editor'; id: string; walk?: boolean; review?: boolean; from?: 'build' | 'plan' | 'review' }
  | { name: 'library'; from?: 'libhome' }
  | { name: 'libhome' }
  | { name: 'archive' }
  | { name: 'profile' }
  | { name: 'track'; start?: TrackScreen; title?: string }
  | { name: 'rules' }
  | { name: 'rosters' }
  | { name: 'hometile' }
  | { name: 'teams'; team?: string }
  | { name: 'event'; id: string }
  | { name: 'sandbox'; open: 'last' | 'shelf' | { id: string; mode: 'make' | 'walk' | 'plan' } };

export default function App() {
  const [library, setLibrary] = useState<BunkerType[] | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [live, setLive] = useState<DodgyEvent | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  useEffect(() => {
    void (async () => {
      const [lib0, s0] = await Promise.all([loadLibrary(), loadSettings()]);
      let lib = lib0;
      let s = s0;
      // A ready-made World Cup layout, added once (rebuilt Dec 11 from the official chart).
      if (!s.seeded?.includes('worldcup-2021')) {
        await seedWorldCup();
        s = { ...s, seeded: [...(s.seeded ?? []), 'worldcup', 'worldcup-cans', 'worldcup-2021'] };
        void saveSettings(s);
      }
      // Test case: the 2021 World Cup Pro tournament with all 20 rosters, brackets, and results (added once).
      if (!s.seeded?.includes('worldcup-2021-tour')) {
        // Loaded only the one time it's needed, so it doesn't slow every launch.
        await (await import('./track/seedWorldCup2021')).seedWorldCup2021();
        s = { ...s, seeded: [...(s.seeded ?? []), 'worldcup-2021-tour'] };
        void saveSettings(s);
      }
      // Test case: the 2026 World Cup Pro tournament with all 24 rosters, brackets, and Sunday results (added once).
      if (!s.seeded?.includes('worldcup-2026-tour')) {
        // Loaded only the one time it's needed, so it doesn't slow every launch.
        await (await import('./track/seedWorldCup2026')).seedWorldCup2026();
        s = { ...s, seeded: [...(s.seeded ?? []), 'worldcup-2026-tour'] };
        void saveSettings(s);
      }
      // The 2026 World Cup's other X-Ball divisions (WNXL Pro, Semi-Pro, D2) and every score (added once).
      if (!s.seeded?.includes('worldcup-2026-divisions')) {
        // Loaded only the one time it's needed, so it doesn't slow every launch.
        await (await import('./track/seedWorldCupDivisions')).seedWorldCupDivisions();
        s = { ...s, seeded: [...(s.seeded ?? []), 'worldcup-2026-divisions'] };
        void saveSettings(s);
      }
      // The 2026 World Cup layout, traced from the NXL map, and sets 1 and 2 of the Sunday
      // wild card, logged from the broadcast (Goldy, Dec 12-13). Runs once per version; matches nobody has added points to
      // get the newest seeded points.
      if (!s.seeded?.includes('worldcup-2026-broadcast-v3')) {
        const wc = await import('./track/seedWorldCup2026');
        const old = ['worldcup-2026-broadcast', 'worldcup-2026-broadcast-set2'];
        if (!s.seeded?.some((f) => old.includes(f))) await wc.fillWorldCup2026Layout();
        await wc.nameWorldCup2026Bunkers();
        await (await import('./track/seedWorldCup2026Points')).seedWorldCup2026Points();
        s = { ...s, seeded: [...(s.seeded ?? []).filter((f) => !old.includes(f)), 'worldcup-2026-broadcast-v3'] };
        void saveSettings(s);
      }
      // Jersey numbers and positions for the 2026 World Cup Pro rosters, from Pro Paintball DB (Dec 12; added once, blanks only).
      if (!s.seeded?.includes('worldcup-2026-ppdb')) {
        await (await import('./track/seedWorldCup2026Info')).addWorldCup2026PlayerInfo();
        s = { ...s, seeded: [...(s.seeded ?? []), 'worldcup-2026-ppdb'] };
        void saveSettings(s);
      }
      // Goldy's Jungle Cats scouting: roster numbers and positions, player notes, and Cincy team notes (Dec 12; once).
      if (!s.seeded?.includes('jungle-cats-scouting')) {
        await (await import('./track/seedJungleCats')).addJungleCatsScouting();
        s = { ...s, seeded: [...(s.seeded ?? []), 'jungle-cats-scouting'] };
        void saveSettings(s);
      }
      // Headshots of the Jungle Cats players, from Goldy's slides (Dec 13; once, keeps photos already picked).
      if (!s.seeded?.includes('jungle-cats-photos')) {
        await (await import('./track/seedJungleCats')).addJungleCatsPhotos();
        s = { ...s, seeded: [...(s.seeded ?? []), 'jungle-cats-photos'] };
        void saveSettings(s);
      }
      // The World Cup 2026 Doritos, refitted to the NXL map after the Doritos were resized (Goldy, Dec 12; once).
      if (!s.seeded?.includes('worldcup-2026-doritos-fit')) {
        await (await import('./track/seedWorldCup2026')).fitWorldCup2026Doritos();
        s = { ...s, seeded: [...(s.seeded ?? []), 'worldcup-2026-doritos-fit'] };
        void saveSettings(s);
      }
      // Scores for the 2021 World Cup tournament, so they show in Stats › Results (added once).
      if (!s.seeded?.includes('worldcup-2021-games')) {
        await (await import('./track/seedWorldCup2021')).addWorldCup2021Games();
        s = { ...s, seeded: [...(s.seeded ?? []), 'worldcup-2021-games'] };
        void saveSettings(s);
      }
      // Goldy (Dec 12): the pin is 3 ft across for everyone. A pin size typed on this device before then is dropped, once.
      if (!s.seeded?.includes('pin-3ft')) {
        lib = lib.map((t) => (t.id === 'pin' && t.edited ? { ...DEFAULT_LIBRARY.find((d) => d.id === 'pin')!, name: t.name } : t));
        void saveLibrary(lib);
        s = { ...s, seeded: [...(s.seeded ?? []), 'pin-3ft'] };
        void saveSettings(s);
      }
      // Candy and Desert were replaced by Blaze: switch to it, with Blaze's bunker colors.
      if (s.viewStyle === ('candy' as string) || s.viewStyle === ('desert' as string)) {
        const d = lookById('blaze');
        s = { ...s, viewStyle: d.id, bodyColor: d.body, capColor: d.cap };
        void saveSettings(s);
      }
      // Cozy is now Linen, and Woodsy is now Lodge (Dec 11): same look, same colors, new name.
      if (s.viewStyle === ('cozy' as string) || s.viewStyle === ('woodsy' as string)) {
        s = { ...s, viewStyle: lookById(s.viewStyle).id };
        void saveSettings(s);
      }
      // Linen and Lodge grew up (Dec 11): anyone still on their old bunker colors gets the new ones.
      const oldColors: Record<string, [string, string]> = { linen: ['#ec7b62', '#78b4dc'], lodge: ['#c8643a', '#2f6b4f'] };
      const old = s.viewStyle ? oldColors[s.viewStyle] : undefined;
      if (old && s.bodyColor === old[0] && s.capColor === old[1]) {
        const d = lookById(s.viewStyle);
        s = { ...s, bodyColor: d.body, capColor: d.cap };
        void saveSettings(s);
      }
      // Beach and Chill were removed (Dec 11): switch to Standard, with Standard's bunker colors.
      if (s.viewStyle === ('beach' as string) || s.viewStyle === ('chill' as string)) {
        const d = lookById('standard');
        s = { ...s, viewStyle: d.id, bodyColor: d.body, capColor: d.cap };
        void saveSettings(s);
      }
      // The move to events (docs/restructure-plan.md, section 7): once, after the starter data above.
      // ?undo-events takes it back out (and keeps it out); ?redo-events lets it run again.
      const ask = new URLSearchParams(location.search);
      if (ask.has('undo-events') || ask.has('redo-events')) {
        if (ask.has('undo-events')) {
          await (await import('./events/migrate')).undoEvents();
          s = { ...s, seeded: [...(s.seeded ?? []).filter((x) => x !== 'events-v1' && x !== 'events-v1-off'), 'events-v1-off'] };
        } else {
          s = { ...s, seeded: (s.seeded ?? []).filter((x) => x !== 'events-v1-off') };
        }
        void saveSettings(s);
        history.replaceState(null, '', location.pathname);
      }
      if (!s.seeded?.includes('events-v1') && !s.seeded?.includes('events-v1-off')) {
        try {
          // Loaded only the one time it's needed, so it doesn't slow every launch.
          await (await import('./events/migrate')).moveToEvents();
          s = { ...s, seeded: [...(s.seeded ?? []), 'events-v1'] };
          void saveSettings(s);
        } catch (e) {
          console.warn('Move to events did not finish; it will try again next launch.', e);
        }
      }
      // The Library (Phase 3): one team list from every Pro tournament, once. ?undo-library takes it back out.
      if (ask.has('undo-library')) {
        await (await import('./library/migrate')).undoLibrary();
        s = { ...s, seeded: [...(s.seeded ?? []).filter((x) => x !== 'library-v1'), 'library-v1-off'] };
        void saveSettings(s);
        history.replaceState(null, '', location.pathname);
      }
      if (ask.has('redo-library')) {
        s = { ...s, seeded: (s.seeded ?? []).filter((x) => x !== 'library-v1-off') };
        void saveSettings(s);
        history.replaceState(null, '', location.pathname);
      }
      if (s.seeded?.includes('events-v1') && !s.seeded.includes('library-v1') && !s.seeded.includes('library-v1-off')) {
        try {
          await (await import('./library/migrate')).buildLibrary();
          s = { ...s, seeded: [...(s.seeded ?? []), 'library-v1'] };
          void saveSettings(s);
        } catch (e) {
          console.warn('The Library move did not finish; it will try again next launch.', e);
        }
      }
      // World Cup 2025: Pro tournament, a closed event, and its teams in the Library, once.
      if (s.seeded?.includes('library-v1') && !s.seeded.includes('worldcup-2025')) {
        try {
          await (await import('./library/seed2025')).addWorldCup2025();
          s = { ...s, seeded: [...(s.seeded ?? []), 'worldcup-2025'] };
          void saveSettings(s);
        } catch (e) {
          console.warn('Adding World Cup 2025 did not finish; it will try again next launch.', e);
        }
      }
      // World Cup 2026 Semi-Pro and WNXL teams, once.
      if (s.seeded?.includes('library-v1') && !s.seeded.includes('library-wc26-divs')) {
        try {
          await (await import('./library/seedDivisions2026')).addDivisions2026();
          s = { ...s, seeded: [...(s.seeded ?? []), 'library-wc26-divs'] };
          void saveSettings(s);
        } catch (e) {
          console.warn('Adding the Semi-Pro and WNXL teams did not finish; it will try again next launch.', e);
        }
      }
      // The 2026 NXL layouts traced from the league's pictures (Tampa Bay, Mid-Atlantic, Midwest, Lonestar), once.
      if (!s.seeded?.includes('nxl-2026-layouts')) {
        try {
          await (await import('./lib/seedNxl2026')).seedNxl2026(!!s.seeded?.includes('events-v1'));
          s = { ...s, seeded: [...(s.seeded ?? []), 'nxl-2026-layouts'] };
          void saveSettings(s);
        } catch (e) {
          console.warn('Adding the 2026 NXL layouts did not finish; it will try again next launch.', e);
        }
      }
      setSettings(s);
      setLibrary(lib);
      void requestPersistence();
      const last = START_LAST;
      const live = await liveEvent().catch(() => undefined);
      setLive(live ?? null);
      // Match tracking reopens exactly where it was, even after Safari was closed.
      if (savedTrackScreen()) setScreen({ name: 'track' });
      // A fresh start while an event is live opens where its shortcuts say (the house button still goes Home).
      else if (!last && live) {
        const to = { ...DEFAULT_SHORTCUTS, ...live.shortcuts }.openTo;
        const main = live.layoutIds[0];
        if (to === 'event') setScreen({ name: 'event', id: live.id });
        else if (to === 'track-next') setScreen({ name: 'track', start: live.tournamentId ? { name: 'tour', id: live.tournamentId } : { name: 'home' }, title: 'Track' });
        else if (to === 'walk3d' && main) setScreen({ name: 'editor', id: main, walk: true, review: true, from: 'review' });
        else if (to === 'schedule') setScreen({ name: 'track', start: { name: 'stats', tab: 'schedule', tourId: live.tournamentId }, title: 'Stats' });
      }
      else if (last) {
        try {
          // Older saves may use Study (now Review) and Track's old page names.
          const saved = upgradeScreen<Screen & { title?: string }>(last);
          // Scout was renamed Track (Dec 11).
          if (saved?.title === 'Scout') saved.title = 'Track';
          setScreen(saved);
        } catch {
          /* ignore */
        }
      }
    })();
  }, []);

  useEffect(() => {
    sessionStorage.setItem('dodgy:lastScreen', JSON.stringify(screen));
  }, [screen]);

  // The live event can change on Home or an event page: check again whenever the screen changes (one small read).
  useEffect(() => {
    void liveEvent().then((e) => setLive(e ?? null)).catch(() => {});
  }, [screen]);

  // Keep the screen awake while an event is live (Screen Wake Lock, Safari 16.4 and later).
  const awake = !!live && { ...DEFAULT_SHORTCUTS.field, ...live.shortcuts?.field }.keepAwake;
  useEffect(() => {
    if (!awake || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const ask = () => {
      if (document.visibilityState === 'visible') void navigator.wakeLock.request('screen').then((l) => (lock = l)).catch(() => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      document.removeEventListener('visibilitychange', ask);
      void lock?.release().catch(() => {});
    };
  }, [awake]);

  const updateSettings = (patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveSettings(next);
      return next;
    });
  };

  const updateLibrary = (lib: BunkerType[]) => {
    setLibrary(lib);
    void saveLibrary(lib);
  };

  // Bunker colors: the body and the tops/ends can be changed, but each stays in its place.
  setPalette(settings.bodyColor, settings.capColor);
  // View style: visual only.
  // A live event can switch to a field-side theme; the user's own theme comes back when it isn't live.
  setLook(live?.shortcuts?.field?.sunTheme ?? settings.viewStyle);

  if (!library) return <div className="loading"><img className="brand-logo" src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="Dodgy" width={96} height={96} style={{ margin: '0 auto' }} />Loading…</div>;

  const theme = {
    theme: settings.viewStyle,
    // A theme also sets the bunker colors; the color picker can still change them afterward.
    setTheme: (id: ViewStyle) => {
      const l = lookById(id);
      updateSettings({ viewStyle: l.id, bodyColor: l.body, capColor: l.cap });
    },
  };
  const lib = library;
  // Home button (upper left on every page): straight home, and tracking won't reopen on relaunch.
  const goHome = () => {
    localStorage.removeItem('dodgy:track:screen');
    setScreen({ name: 'home' });
  };
  return (
    <ThemeContext.Provider value={theme}>
      <GoHomeContext.Provider value={goHome}>
        <div className="app-shell">
          <SideRail current={railKey()} onGo={goRail} />
          <div className="app-main">
            <Suspense fallback={<div className="loading">Loading…</div>}>{page()}</Suspense>
          </div>
        </div>
      </GoHomeContext.Provider>
    </ThemeContext.Provider>
  );

  /** Which side bar item this screen belongs to. */
  function railKey(): RailKey {
    switch (screen.name) {
      case 'layouts':
        return screen.mode;
      case 'editor':
        return screen.review ? 'review' : screen.walk ? (screen.from === 'review' ? 'review' : 'plan') : screen.from ?? 'build';
      case 'track':
        return screen.title === 'Stats' ? 'stats' : 'track';
      case 'library':
      case 'libhome':
        return 'library';
      case 'archive':
        return 'archive';
      case 'sandbox':
        return 'sandbox';
      case 'rules':
        return 'rules';
      case 'profile':
        return 'profile';
      case 'rosters':
      case 'teams':
      case 'hometile':
        return 'build';
      default:
        return 'home';
    }
  }

  function goRail(k: RailKey) {
    if (k === 'home') goHome();
    else if (k === 'rules') setScreen({ name: 'rules' });
    else if (k === 'profile') setScreen({ name: 'profile' });
    else if (k === 'sandbox') setScreen({ name: 'sandbox', open: 'last' });
    else if (k === 'track') {
      localStorage.removeItem('dodgy:track:screen');
      setScreen({ name: 'track', start: { name: 'home' }, title: 'Track' });
    } else if (k === 'stats') setScreen({ name: 'track', start: { name: 'stats' }, title: 'Stats' });
    else openSection(k);
  }

  function openSection(s: Section) {
    if (s === 'build' || s === 'plan' || s === 'review') setScreen({ name: 'layouts', mode: s });
    // Play (our practice and games) and Scouting (other teams) both use match tracking.
    else if (s === 'play') setScreen({ name: 'track', start: { name: 'home' }, title: 'Play' });
    else if (s === 'library') setScreen({ name: 'libhome' });
    else if (s === 'archive') setScreen({ name: 'archive' });
    else if (s === 'scout') setScreen({ name: 'track', start: { name: 'home' }, title: 'Track' });
    else setScreen({ name: 'track', start: { name: 'stats' }, title: 'Stats' });
  }

  function page() {

  if (screen.name === 'editor') {
    return (
      <Editor
        key={screen.id}
        layoutId={screen.id}
        walk={screen.walk}
        review={!!screen.review}
        onSection={(walk) => setScreen({ ...screen, walk, review: false })}
        onReview={(on) => setScreen({ ...screen, walk: true, review: on })}
        library={lib}
        settings={settings}
        onSettings={updateSettings}
        onBack={() => setScreen({ name: 'layouts', mode: screen.from ?? 'build' })}
      />
    );
  }
  if (screen.name === 'track') {
    return <TrackApp library={lib} start={screen.start} title={screen.title} onExit={() => setScreen({ name: 'home' })} />;
  }
  if (screen.name === 'library') {
    return <LibraryScreen library={lib} onChange={updateLibrary} onBack={() => setScreen(screen.from ? { name: screen.from } : { name: 'layouts', mode: 'build' })} />;
  }
  if (screen.name === 'archive') {
    return <ArchiveScreen onEvent={(id) => setScreen({ name: 'event', id })} />;
  }
  if (screen.name === 'profile') {
    return <ProfileScreen settings={settings} onSettings={updateSettings} />;
  }
  if (screen.name === 'libhome') {
    return <LibraryHome bunkers={lib} onBunkers={() => setScreen({ name: 'library', from: 'libhome' })} onRules={() => setScreen({ name: 'rules' })} onTeamPage={(team) => setScreen({ name: 'teams', team })} />;
  }
  if (screen.name === 'layouts') {
    const mode = screen.mode;
    return (
      <LayoutsScreen
        key={mode}
        mode={mode}
        // Build opens the editor (or Plan, if it's built); Plan and Review always open the field walk.
        onOpen={(id) => setScreen({ name: 'editor', id, walk: mode === 'build' ? undefined : true, review: mode === 'review', from: mode })}
        onLibrary={() => setScreen({ name: 'library' })}
        onRosters={() => setScreen({ name: 'rosters' })}
        onTeams={() => setScreen({ name: 'teams' })}
        onHomeTile={() => setScreen({ name: 'hometile' })}
        onHome={() => setScreen({ name: 'home' })}
      />
    );
  }
  if (screen.name === 'sandbox') {
    return <SandboxScreen library={lib} settings={settings} onSettings={updateSettings} start={screen.open} />;
  }
  if (screen.name === 'event') {
    return (
      <EventScreen
        eventId={screen.id}
        onLayout={(id, mode) => setScreen({ name: 'editor', id, walk: mode !== 'build', review: mode === 'review', from: mode })}
        onTrack={(tourId) => setScreen({ name: 'track', start: tourId ? { name: 'tour', id: tourId } : { name: 'home' }, title: 'Track' })}
        onStats={(tourId, tab) => setScreen({ name: 'track', start: { name: 'stats', tab: tab === 'teams' ? 'teams' : tab, tourId }, title: 'Stats' })}
        onRosters={() => setScreen({ name: 'rosters' })}
        onBuild={() => setScreen({ name: 'layouts', mode: 'build' })}
      />
    );
  }
  if (screen.name === 'rosters') {
    return <RostersScreen onBack={() => setScreen({ name: 'layouts', mode: 'build' })} onTeamPage={(team) => setScreen({ name: 'teams', team })} />;
  }
  if (screen.name === 'teams') {
    return <TeamsScreen start={screen.team} onBack={() => setScreen({ name: 'layouts', mode: 'build' })} />;
  }
  if (screen.name === 'hometile') {
    return <HomeTileScreen onBack={() => setScreen({ name: 'layouts', mode: 'build' })} />;
  }
  if (screen.name === 'rules') {
    return <RulesScreen onBack={() => setScreen({ name: 'home' })} />;
  }
  return (
    <Home onSection={openSection} onTile={(where, tourId) => setScreen(where === 'rosters' ? { name: 'rosters' } : { name: 'track', start: { name: 'stats', tab: where === 'schedule' ? 'schedule' : undefined, tourId }, title: 'Stats' })} onRules={() => setScreen({ name: 'rules' })} settings={settings} onSettings={updateSettings}
      events={{
        onLayout: (id, mode) => setScreen({ name: 'editor', id, walk: mode !== 'build', review: mode === 'review', from: mode }),
        onTrack: (tourId) => setScreen({ name: 'track', start: tourId ? { name: 'tour', id: tourId } : { name: 'home' }, title: 'Track' }),
        onTeam: (key) => setScreen({ name: 'track', start: { name: 'team', team: key }, title: 'Stats' }),
        onBuild: () => setScreen({ name: 'layouts', mode: 'build' }),
        onEvent: (id) => setScreen({ name: 'event', id }),
        onStats: (tourId, tab) => setScreen({ name: 'track', start: { name: 'stats', tab, tourId }, title: 'Stats' }),
        onSandbox: (open) => setScreen({ name: 'sandbox', open: open ?? 'last' }),
      }} />
  );
  }
}
