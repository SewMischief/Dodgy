import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { textToSpot } from './slides/spot';
import type { BunkerType, Settings, ViewStyle } from './lib/types';
import { DEFAULT_SETTINGS } from './lib/types';
import { DEFAULT_LIBRARY, setPalette } from './lib/library';
import { setLook, themePick } from './lib/look';
import { ThemeContext, useFontPick } from './components/PageTools';
import { listLayouts, loadLibrary, loadSettings, requestPersistence, saveLibrary, saveSettings } from './lib/store';
import { runStartup } from './lib/startup';
import { STARTUP_STEPS } from './lib/startupSteps';
import { holdUpdates } from './lib/update';
import Home, { type Section } from './components/Home';
import StartScreen from './components/StartScreen';
import { GoHomeContext } from './components/HomeButton';
import DodgyMenu, { DodgyNavContext, type GoKey } from './components/DodgyMenu';
import { homeField } from './events/homeEvent';
import { defaultIn } from './lib/defaultLayout';
import ModeTabs from './shell/ModeTabs';
import { modeTabs, placeOf, tabOf, type Mode, type Place, type Screen } from './shell/modes';
import { loadPlace, openAt, reopened, savePlace } from './shell/place';
import { loadOutdoor, useOutdoor } from './track/outdoor';
import { DEFAULT_SHORTCUTS, liveEvent } from './events/store';
import type { DodgyEvent } from './events/types';
import VersionTag from './components/VersionTag';

// Read before the app saves its first screen: where it was, and whether this is a reload or a fresh start.
const SAVED_PLACE = loadPlace(localStorage);
const RELOAD = reopened(sessionStorage);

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
const ReviewHome = lazy(() => import('./review/ReviewHome'));
const TeamScreen = lazy(() => import('./components/TeamScreen'));
const ProfileScreen = lazy(() => import('./components/ProfileScreen'));

export default function App() {
  const [library, setLibrary] = useState<BunkerType[] | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const fontPick = useFontPick();
  const [live, setLive] = useState<DodgyEvent | null>(null);
  // A fresh start opens on Home (Dec 15), unless a reload or a live event's own start setting says otherwise.
  // A field slide's QR code opens the app on Fields, which takes you to the slide's spot (Slide-A).
  const [screen, setScreen] = useState<Screen>(() => (textToSpot(location.hash) ? { name: 'sandbox', open: 'last' } : { name: 'start' }));
  /** The page last open in each mode, so switching modes comes back to it. */
  const lastIn = useRef<Partial<Record<Mode, Screen>>>({});
  /** Startup steps that didn't finish this launch (they try again next launch). */
  const [failed, setFailed] = useState<string[]>([]);
  /** Live's outdoor look (high contrast for bright sun), shared with Track's switch. */
  const outdoor = useOutdoor();

  useEffect(() => {
    void (async () => {
      let saved: [BunkerType[], Settings];
      try {
        saved = await Promise.all([loadLibrary(), loadSettings()]);
      } catch (e) {
        // Storage can't be read: open with the built-in bunkers and skip the one-time steps, so nothing is redone.
        console.warn('Saved settings could not be read', e);
        setFailed(['Reading your saved settings']);
        setLibrary(DEFAULT_LIBRARY);
        return;
      }
      const [library0, settings0] = saved;
      // The one-time steps, in order; each catches its own errors (src/lib/startupSteps.ts).
      const done = await runStartup(STARTUP_STEPS, { settings: settings0, library: library0 }, { settings: saveSettings, library: saveLibrary });
      const s = done.settings;
      const lib = done.library;
      setFailed(done.failed);
      setSettings(s);
      setLibrary(lib);
      void requestPersistence();
      void loadOutdoor().catch(() => {});
      const live = await liveEvent().catch(() => undefined);
      setLive(live ?? null);
      holdUpdates(!!live);
      // One saved place: a reload, or a game being tracked, reopens exactly where it was.
      const back = openAt(SAVED_PLACE, RELOAD);
      if (back) setScreen(back);
      // A fresh start while an event is live opens where its shortcuts say.
      else if (live) {
        const to = { ...DEFAULT_SHORTCUTS, ...live.shortcuts }.openTo;
        const main = live.layoutIds[0];
        if (to === 'event') setScreen({ name: 'event', id: live.id });
        else if (to === 'track-next') setScreen({ name: 'track', start: live.tournamentId ? { name: 'tour', id: live.tournamentId } : { name: 'home' }, title: 'Scout' });
        else if (to === 'walk3d' && main) setScreen({ name: 'editor', id: main, walk: true, review: true, live: true });
        else if (to === 'schedule') setScreen({ name: 'track', start: { name: 'stats', tab: 'schedule', tourId: live.tournamentId }, title: 'Stats' });
      }
    })();
  }, []);

  useEffect(() => {
    savePlace(localStorage, screen);
    const p = placeOf(screen, !!live);
    if (p === 'prep' || p === 'live' || p === 'review') lastIn.current[p] = screen;
  }, [screen, live]);

  // The live event can change on Home or an event page: check again whenever the screen changes (one small read).
  useEffect(() => {
    void liveEvent()
      .then((e) => {
        setLive(e ?? null);
        // Updates wait while an event is Live (src/lib/update.ts).
        holdUpdates(!!e);
      })
      .catch(() => {});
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
  setPalette(settings.bodyColor, settings.capColor, settings.mirrorColors);
  // View style: visual only.
  // A live event can switch to a field-side theme; the user's own theme comes back when it isn't live.
  setLook(live?.shortcuts?.field?.sunTheme ?? settings.viewStyle);

  if (!library) return <div className="loading"><img className="brand-logo" src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="Dodgy" width={96} height={96} style={{ margin: '0 auto' }} />Loading…</div>;

  const theme = {
    ...fontPick,
    theme: settings.viewStyle,
    setTheme: (id: ViewStyle) => updateSettings(themePick(id, settings)),
    themeColors: !!settings.themeColors,
    setThemeColors: (themeColors: boolean) => updateSettings({ themeColors }),
  };
  const lib = library;
  const place = placeOf(screen, !!live);
  const mode = place === 'prep' || place === 'live' || place === 'review' ? place : null;
  // Home button (pages that still have one): straight home.
  const goHome = () => setScreen({ name: 'start' });
  return (
    <ThemeContext.Provider value={theme}>
      <GoHomeContext.Provider value={goHome}>
        {/* Home wears its own Lodge-by-day colors, menu included (Goldy's pick Q, Dec 15). */}
        <div className="app-shell" data-home={place === 'start' ? 'lodge-day' : undefined}>
          <DodgyNavContext.Provider value={{ current: place, go: goMenu }}>
          <DodgyMenu />
          <VersionTag />
          <div className="app-main">
            {mode && <ModeTabs mode={mode} tabs={modeTabs(mode, live)} on={tabOf(screen, !!live)} onGo={(t) => goTab(t.screen)} />}
            {failed.length > 0 && (
              <p className="startup-failed" role="status">
                Dodgy couldn’t finish: {failed.join(', ')}. Everything else works, and it will try again next time Dodgy opens.
                <button className="btn" onClick={() => setFailed([])} aria-label="Close this message">✕</button>
              </p>
            )}
            <div className={'app-page' + (mode === 'live' && outdoor ? ' outdoor' : '')}>
              <Suspense fallback={<div className="loading">Loading…</div>}>{page()}</Suspense>
            </div>
          </div>
          </DodgyNavContext.Provider>
        </div>
      </GoHomeContext.Provider>
    </ThemeContext.Provider>
  );

  /** The Dodgy menu's Go to and More. Plan opens the default layout, or the event's main one, like Home's Plan button. */
  function goMenu(k: GoKey) {
    if (k === 'events') setScreen({ name: 'home' });
    else if (k === 'plan')
      void homeField()
        .then(({ field }) => setScreen(field ? { name: 'editor', id: field, walk: true } : { name: 'home' }))
        .catch(() => setScreen({ name: 'home' }));
    else goRail(k);
  }

  /** A menu place: a mode reopens the page you last had in it, or its first page. */
  function goRail(k: Exclude<Place, 'team'>) {
    if (k === 'start') setScreen({ name: 'start' });
    else if (k === 'rules') setScreen({ name: 'rules' });
    else if (k === 'profile') setScreen({ name: 'profile' });
    else if (k === 'sandbox') void goFields().catch(() => setScreen({ name: 'sandbox', open: 'last' }));
    else if (k === 'library') setScreen({ name: 'libhome' });
    else goTab(lastIn.current[k] ?? modeTabs(k, live)[0].screen);
  }

  /** Fields opens on the default layout when one is picked, else on the last field. */
  async function goFields() {
    const id = defaultIn(await listLayouts())?.id;
    if (id) {
      const { listEventFields, lastField, rememberField } = await import('./sandbox/store');
      const inEvents = await listEventFields();
      if (inEvents.some((f) => f.id === id)) return setScreen({ name: 'editor', id, walk: true, review: true });
      if (lastField()?.id !== id) rememberField(id, 'walk');
    }
    setScreen({ name: 'sandbox', open: 'last' });
  }

  function goTab(s: Screen) {
    setScreen(s);
  }

  function openSection(s: Section) {
    if (s === 'build') setScreen({ name: 'layouts' });
    else if (s === 'plan' || s === 'review') setScreen({ name: 'sandbox', open: 'shelf' });
    // Play (our practice and games) and Scouting (other teams) both use match tracking.
    else if (s === 'play') setScreen({ name: 'track', start: { name: 'home' }, title: 'Play' });
    else if (s === 'library') setScreen({ name: 'libhome' });
    else if (s === 'archive') setScreen({ name: 'archive' });
    else if (s === 'scout') setScreen({ name: 'track', start: { name: 'home' }, title: 'Scout' });
    else setScreen({ name: 'track', start: { name: 'stats' }, title: 'Stats' });
  }

  function page() {

  if (screen.name === 'start') {
    return (
      <StartScreen
        onPlan={(id) => setScreen({ name: 'editor', id, walk: true })}
        onScout={() => goRail('live')}
        onReview={() => goRail('review')}
        onEvents={() => setScreen({ name: 'home' })}
        onFields={() => setScreen({ name: 'sandbox', open: 'shelf' })}
        onTeam={() => setScreen({ name: 'team' })}
      />
    );
  }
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
        backLabel={screen.live ? 'Live' : 'Fields'}
        onBack={() => setScreen(screen.live ? { name: 'home' } : { name: 'sandbox', open: 'shelf' })}
      />
    );
  }
  if (screen.name === 'track') {
    // Track's own pages are part of the one saved place (the app keeps where Track is, not Track itself).
    return <TrackApp key={place} library={lib} start={screen.start} title={screen.title} onScreen={(start) => setScreen({ ...screen, start })} onExit={() => setScreen({ name: 'home' })} />;
  }
  if (screen.name === 'library') {
    return <LibraryScreen library={lib} onChange={updateLibrary} onBack={() => setScreen(screen.from ? { name: screen.from } : { name: 'layouts' })} />;
  }
  if (screen.name === 'review') {
    const stats = (start: { matchId?: string; tab?: 'combine'; tourId?: string }) => setScreen({ name: 'track', start: { name: 'stats', ...start }, title: 'Stats' });
    return <ReviewHome onReplay={(matchId) => stats({ matchId })} onSettle={(tourId) => stats({ tab: 'combine', tourId })} onStats={(tourId) => stats({ tourId })} />;
  }
  if (screen.name === 'archive') {
    return <ArchiveScreen onEvent={(id) => setScreen({ name: 'event', id })} onTour={(id) => setScreen({ name: 'track', start: { name: 'tour', id }, title: 'Scout' })} />;
  }
  if (screen.name === 'profile') {
    return <ProfileScreen settings={settings} onSettings={updateSettings} />;
  }
  if (screen.name === 'libhome') {
    return <LibraryHome bunkers={lib} onBunkers={() => setScreen({ name: 'library', from: 'libhome' })} onRules={() => setScreen({ name: 'rules' })} onArchive={() => setScreen({ name: 'archive' })} onTeamPage={(team) => setScreen({ name: 'teams', team })} />;
  }
  if (screen.name === 'layouts') {
    return (
      <LayoutsScreen
        // A layout opens in Fields: the editor, or Plan if it's built.
        onOpen={(id) => setScreen({ name: 'editor', id })}
        onLibrary={() => setScreen({ name: 'library' })}
        onHomeTile={() => setScreen({ name: 'hometile' })}
      />
    );
  }
  if (screen.name === 'sandbox') {
    // An event's field opens in the full editor (event details, notes, photo), and Back comes home to Fields.
    return <SandboxScreen library={lib} settings={settings} onSettings={updateSettings} start={screen.open} onEventField={(id, m) => setScreen({ name: 'editor', id, walk: m !== 'build', review: m === 'walk' })} />;
  }
  if (screen.name === 'event') {
    return (
      <EventScreen
        eventId={screen.id}
        onLayout={(id, mode) => setScreen({ name: 'editor', id, walk: mode !== 'build', review: mode === 'review' })}
        onTrack={(tourId) => setScreen({ name: 'track', start: tourId ? { name: 'tour', id: tourId } : { name: 'home' }, title: 'Scout' })}
        onStats={(tourId, tab) => setScreen({ name: 'track', start: { name: 'stats', tab: tab === 'teams' ? 'teams' : tab, tourId }, title: 'Stats' })}
        onRosters={() => setScreen({ name: 'rosters' })}
        onBuild={() => setScreen({ name: 'layouts' })}
      />
    );
  }
  if (screen.name === 'team') {
    return <TeamScreen onHome={goHome} onRoster={() => setScreen({ name: 'rosters', from: 'team' })} />;
  }
  if (screen.name === 'rosters') {
    return <RostersScreen backLabel={screen.from ? 'Team' : 'Build'} onBack={() => setScreen(screen.from ? { name: 'team' } : { name: 'home' })} onTeamPage={(team) => setScreen({ name: 'teams', team })} />;
  }
  if (screen.name === 'teams') {
    return <TeamsScreen start={screen.team} onBack={() => setScreen({ name: 'home' })} />;
  }
  if (screen.name === 'hometile') {
    return <HomeTileScreen onBack={() => setScreen({ name: 'layouts' })} />;
  }
  if (screen.name === 'rules') {
    return <RulesScreen onBack={() => setScreen({ name: 'home' })} />;
  }
  return (
    <Home onSection={openSection} onTile={(where, tourId) => setScreen(where === 'rosters' ? { name: 'rosters' } : { name: 'track', start: { name: 'stats', tab: where === 'schedule' ? 'schedule' : undefined, tourId }, title: 'Stats' })} onRules={() => setScreen({ name: 'rules' })} settings={settings} onSettings={updateSettings}
      events={{
        onLayout: (id, mode) => setScreen({ name: 'editor', id, walk: mode !== 'build', review: mode === 'review' }),
        onTrack: (tourId) => setScreen({ name: 'track', start: tourId ? { name: 'tour', id: tourId } : { name: 'home' }, title: 'Scout' }),
        onTeam: (key) => setScreen({ name: 'track', start: { name: 'team', team: key }, title: 'Stats' }),
        onBuild: () => setScreen({ name: 'layouts' }),
        onEvent: (id) => setScreen({ name: 'event', id }),
        onStats: (tourId, tab) => setScreen({ name: 'track', start: { name: 'stats', tab, tourId }, title: 'Stats' }),
        onSandbox: (open) => setScreen({ name: 'sandbox', open: open ?? 'last' }),
        onField: (id) => setScreen({ name: 'editor', id, walk: true, review: true, live: true }),
        onMatch: (id) => setScreen({ name: 'track', start: { name: 'match', id, back: { name: 'home' } }, title: 'Scout' }),
        onRules: () => setScreen({ name: 'rules' }),
        onRosters: () => setScreen({ name: 'rosters' }),
      }} />
  );
  }
}
