import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { textToSpot } from './slides/spot';
import type { SandboxMode } from './sandbox/store';
import type { BunkerType, Settings, ViewStyle } from './lib/types';
import { DEFAULT_SETTINGS } from './lib/types';
import { fromTeam } from './lib/teamMe';
import { DEFAULT_LIBRARY, setPalette } from './lib/library';
import { setLook, themePick } from './lib/look';
import { showDrawn } from './lib/marks';
import { ThemeContext, useFontPick } from './components/PageTools';
import { isTeamCopy } from './lib/teamCopy';
import { loadLayout, loadLibrary, loadSettings, requestPersistence, saveLibrary, saveSettings } from './lib/store';
import { runStartup } from './lib/startup';
import { STARTUP_STEPS } from './lib/startupSteps';
import { couldNotRead, maySave, unreadWords } from './lib/unread';
import { holdUpdates } from './lib/update';
import { used, type Section } from './lib/usage';
import Home from './components/Home';
import StartScreen from './components/StartScreen';
import DodgyMenu, { closeDodgyMenu, DodgyNavContext, type GoKey } from './components/DodgyMenu';
import { modeTabs, wayBack, placeOf, tabOf, type Mode, type Place, type Screen } from './shell/modes';
import { loadPlace, openAt, reopened, savePlace } from './shell/place';
import { loadOutdoor, useOutdoor } from './track/outdoor';
import { useUnsaved } from './track/unsaved';
import { DEFAULT_SHORTCUTS, liveEvent } from './events/store';
import type { DodgyEvent } from './events/types';
import { SECTION_ICON } from './lib/sectionIcons';
import VersionTag from './components/VersionTag';
import { Ic } from './lib/lineIcons';
import { onSay } from './lib/say';
import { NOT_SAVED, onNotSaved } from './lib/notSaved';
import { useToast } from './components/Sheet';
import { leavePage } from './notes/box';
import { saveDraft } from './notes/save';
import type { NoteTo } from './notes/all';
import { watchPlans } from './plans/gate';

// Read before the app saves its first screen: where it was, and whether this is a reload or a fresh start.
const SAVED_PLACE = loadPlace(localStorage);
const RELOAD = reopened(sessionStorage);

/** What Goldy's Dodgy use page calls each place. Fields says Build, Walk, or Plan itself. */
const SECTION: Record<Exclude<Place, 'sandbox'>, Section> = { start: 'Home', prep: 'Prep', live: 'Scout', review: 'Review', library: 'Library', rules: 'Rules', profile: 'Profile', team: 'Team' };

// Each section loads when it's first opened, so the app starts quicker.
const LayoutsScreen = lazy(() => import('./components/LayoutsScreen'));
const LibraryScreen = lazy(() => import('./components/LibraryScreen'));
const RulesScreen = lazy(() => import('./components/RulesScreen'));
const RostersScreen = lazy(() => import('./track/RostersScreen'));
const TeamsScreen = lazy(() => import('./track/TeamsScreen'));
const TrackApp = lazy(() => import('./track/TrackApp'));
const EventScreen = lazy(() => import('./components/EventScreen'));
const SandboxScreen = lazy(() => import('./sandbox/SandboxScreen'));
const LibraryHome = lazy(() => import('./library/LibraryHome'));
const ArchiveScreen = lazy(() => import('./archive/ArchiveScreen'));
const ReviewHome = lazy(() => import('./review/ReviewHome'));
const CombinedGame = lazy(() => import('./review/CombinedGame'));
const TeamScreen = lazy(() => import('./components/TeamScreen'));
const PlansScreen = lazy(() => import('./plans/PlansScreen'));
const ProfileScreen = lazy(() => import('./components/ProfileScreen'));

export default function App() {
  const [note, showNote] = useToast();
  useEffect(() => onSay(showNote), []);
  useEffect(() => onNotSaved(showNote), []);
  const [library, setLibrary] = useState<BunkerType[] | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const fontPick = useFontPick();
  const [live, setLive] = useState<DodgyEvent | null>(null);
  // A fresh start opens on Home (Dec 15), unless a reload or a live event's own start setting says otherwise.
  // A field slide's QR code opens the app on Fields, which takes you to the slide's spot (Slide-A).
  const [screen, setScreen] = useState<Screen>(() => (textToSpot(location.hash) ? { name: 'sandbox', open: 'last' } : { name: 'start' }));
  /** The page last open in each mode, so switching modes comes back to it. */
  const teamAsk = useRef<string | undefined>(undefined);
  const lastIn = useRef<Partial<Record<Mode, Screen>>>({});
  /** Goes up when a note opens another field from inside Fields, so the screen starts on it. */
  const [fieldTurn, setFieldTurn] = useState(0);
  /** What didn't work as Dodgy opened (it tries again next launch), in the short message's words and what Home's notice adds. */
  const [trouble, setTrouble] = useState<{ said: string; more?: string } | null>(null);
  /** Startup is done, and the page it opens on is up. */
  const [opened, setOpened] = useState(false);
  const [startNote, showStartNote] = useToast();
  /** Live's outdoor look (high contrast for bright sun), shared with Track's switch. */
  const outdoor = useOutdoor();
  const unsaved = useUnsaved();

  useEffect(() => {
    void (async () => {
      let saved: [BunkerType[], Settings];
      try {
        saved = await Promise.all([loadLibrary(), loadSettings()]);
      } catch (e) {
        // Storage can't be read: open with the built-in bunkers and skip the one-time steps, so nothing is redone.
        console.warn('Saved settings could not be read', e);
        couldNotRead();
        setTrouble({ said: unreadWords('Dodgy') });
        setLibrary(DEFAULT_LIBRARY);
        setOpened(true);
        return;
      }
      const [library0, settings0] = saved;
      // The one-time steps, in order; each catches its own errors (src/lib/startupSteps.ts).
      const done = await runStartup(STARTUP_STEPS, { settings: settings0, library: library0 }, { settings: saveSettings, library: saveLibrary });
      const s = done.settings;
      const lib = done.library;
      if (done.failed.length) setTrouble({ said: `Dodgy couldn’t finish: ${done.failed.join(', ')}.`, more: ' Everything else works, and it will try again next time Dodgy opens.' });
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
        else if (to === 'walk3d' && main) await openField(main, 'walk').catch(() => {});
        else if (to === 'schedule') setScreen({ name: 'track', start: { name: 'stats', tab: 'schedule', tourId: live.tournamentId }, title: 'Stats' });
      }
      setOpened(true);
    })();
  }, []);

  // Home has a notice for it. Anywhere else, it's said for a few seconds, and the notice waits on Home.
  useEffect(() => {
    if (opened && trouble && placeOf(screen, !!live) !== 'start') showStartNote(trouble.said);
  }, [opened]);

  useEffect(saveDraft, []);

  // Newer team plans turn the Dodgy red, and a plan sent with no signal goes out once there is some.
  useEffect(() => watchPlans(screen.name === 'start'), [screen.name === 'start']);

  // Something opened from the menu went to another page: the menu goes with the old one.
  useEffect(() => {
    closeDodgyMenu();
    leavePage();
  }, [screen]);

  useEffect(() => {
    // A reload comes back to Team plans without getting the newer ones again: that takes a tap.
    savePlace(localStorage, screen.name === 'plans' ? { ...screen, get: undefined } : screen);
    const p = placeOf(screen, !!live);
    if (p === 'prep' || p === 'live' || p === 'review') lastIn.current[p] = screen;
  }, [screen, live]);

  useEffect(() => {
    const p = placeOf(screen, !!live);
    if (screen.name === 'plans') used('Plan');
    else if (p !== 'sandbox') used(SECTION[p]);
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
    const keep = maySave('Dodgy', showStartNote);
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (keep) void saveSettings(next);
      return next;
    });
  };

  const updateLibrary = (lib: BunkerType[]) => {
    setLibrary(lib);
    if (maySave('Dodgy', showStartNote)) void saveLibrary(lib);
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
  const tab = tabOf(screen, !!live);
  /** A game and Breakouts say what isn't saved on their own field. Plan and the 3D have no room above theirs. */
  const onField = screen.name === 'sandbox' || (screen.name === 'track' && (screen.start?.name === 'match' || screen.start?.name === 'breakout'));
  const tabs = mode || place === 'team' ? modeTabs(mode ?? 'team', live).map((t) => ({ key: t.key, icon: SECTION_ICON[t.icon], label: t.label, on: t.key === tab, go: () => goTab(t.screen) })) : undefined;
  return (
    <ThemeContext.Provider value={theme}>
        {/* Home wears its own Lodge-by-day colors, menu included (Goldy's pick Q, Dec 15). */}
        <div className="app-shell" data-home={place === 'start' ? 'lodge-day' : undefined}>
          <DodgyNavContext.Provider value={{ current: place, go: goMenu, tabs, openNote, settings, onSettings: updateSettings, plans: (get, from) => setScreen((at) => ({ name: 'plans', from: from ?? (at.name === 'plans' ? at.from : undefined), get: get ? Date.now() : undefined })) }}>
          <DodgyMenu />
          <VersionTag />
          {note}
          <div className="startup-said" role="status">{!(trouble && place === 'start') && startNote}</div>
          <div className="app-main">
            {unsaved && !onField && <p className="not-saved" role="status">{NOT_SAVED}</p>}
            {/* Only on Home, so it never covers a field, a game, or their buttons. */}
            {trouble && place === 'start' && (
              <p className="startup-failed" role="status">
                {trouble.said}{trouble.more}
                <button className="btn" onClick={() => setTrouble(null)} aria-label="Close this message"><Ic n="cross" /></button>
              </p>
            )}
            <div className={'app-page' + (mode === 'live' && outdoor ? ' outdoor' : '')}>
              <Suspense fallback={<div className="loading">Loading…</div>}>{page()}</Suspense>
            </div>
          </div>
          </DodgyNavContext.Provider>
        </div>
    </ThemeContext.Provider>
  );

  /** The Dodgy menu's Go to and More. */
  function goMenu(k: GoKey) {
    if (k === 'events') setScreen({ name: 'home' });
    else if (k === 'archive') setScreen({ name: 'archive' });
    else goRail(k);
  }

  /** A note from the notes list, on the page it was made on. */
  function openNote(to: NoteTo) {
    if ('layout' in to) void openField(to.layout, isTeamCopy(to.layout) ? 'walk' : 'plan').then(() => setFieldTurn((n) => n + 1));
    else if ('team' in to) setScreen({ name: 'teams', team: to.team, player: to.player });
    else setScreen({ name: 'track', start: { name: 'stats', matchId: to.match }, title: 'Stats' });
  }

  /** A menu place: a mode reopens the page you last had in it, or its first page. */
  function goRail(k: Exclude<Place, 'team' | 'sandbox'>) {
    if (k === 'start') setScreen({ name: 'start' });
    else if (k === 'rules') setScreen({ name: 'rules' });
    else if (k === 'profile') setScreen({ name: 'profile' });
    else if (k === 'library') setScreen({ name: 'libhome' });
    else goTab(lastIn.current[k] ?? modeTabs(k, live)[0].screen);
  }

  /** Opens any field in Fields, as its last one, so a reload comes back to whichever field is open by then. */
  async function openField(id: string, mode: SandboxMode) {
    const { rememberField } = await import('./sandbox/store');
    rememberField(id, mode);
    setScreen({ name: 'sandbox', open: 'last', back: wayBack(screen, !!live) ? screen : undefined });
  }

  /** Opens a layout from Team plans. A teammate's plan shows everything drawn on it, whatever was hidden before. */
  async function openPlan(id: string, change: boolean) {
    if (isTeamCopy(id)) {
      const l = await loadLayout(id);
      if (l) updateSettings(showDrawn(l, settings));
    }
    await openField(id, change ? 'plan' : 'walk');
  }

  function onLayout(id: string, mode: 'build' | 'plan' | 'review') {
    void openField(id, mode === 'build' ? 'make' : mode === 'review' ? 'walk' : 'plan');
  }

  function goTab(s: Screen) {
    setScreen(s);
  }

  function page() {

  if (screen.name === 'start') {
    return (
      <StartScreen
        onPlan={(id) => void openField(id, 'plan')}
        onBuild={(id) => void openField(id, 'make')}
        onScout={() => goRail('live')}
        onReview={() => goRail('review')}
        onFields={() => setScreen({ name: 'sandbox', open: 'shelf' })}
        onTeam={(page) => setScreen({ name: 'team', page })}
      />
    );
  }
  if (screen.name === 'track') {
    // Track's own pages are part of the one saved place (the app keeps where Track is, not Track itself).
    return <TrackApp key={place} library={lib} start={screen.start} title={screen.title} onScreen={(start) => setScreen({ ...screen, start })} onExit={() => setScreen({ name: 'home' })} />;
  }
  if (screen.name === 'library') {
    return <LibraryScreen library={lib} onChange={updateLibrary} back={screen.from ? 'Library' : 'Events'} onBack={() => setScreen(screen.from ? { name: screen.from } : { name: 'layouts' })} />;
  }
  if (screen.name === 'review') {
    const stats = (start: { matchId?: string; tourId?: string }) => setScreen({ name: 'track', start: { name: 'stats', ...start }, title: 'Stats' });
    if (screen.game) return <CombinedGame key={screen.game} gameKey={screen.game} library={lib} up={{ to: 'Games', go: () => setScreen({ name: 'review' }) }} />;
    return <ReviewHome onReplay={(matchId) => stats({ matchId })} onCombined={(game) => setScreen({ name: 'review', game })} onStats={(tourId) => stats({ tourId })} />;
  }
  if (screen.name === 'archive') {
    return <ArchiveScreen onEvent={(id) => setScreen({ name: 'event', id })} onTour={(id) => setScreen({ name: 'track', start: { name: 'tour', id }, title: 'Scout' })} />;
  }
  if (screen.name === 'profile') {
    const editInfo = () => {
      teamAsk.current = 'edit';
      setScreen({ name: 'team', page: 'info' });
    };
    return <ProfileScreen settings={settings} onSettings={updateSettings} onEditInfo={editInfo} />;
  }
  if (screen.name === 'libhome') {
    return <LibraryHome bunkers={lib} onBunkers={() => setScreen({ name: 'library', from: 'libhome' })} onRules={() => setScreen({ name: 'rules' })} onArchive={() => setScreen({ name: 'archive' })} onTeamPage={(team) => setScreen({ name: 'teams', team })} />;
  }
  if (screen.name === 'layouts') {
    return (
      <LayoutsScreen
        onOpen={(id, empty) => void openField(id, empty ? 'make' : 'plan')}
        onLibrary={() => setScreen({ name: 'library' })}
        onTeam={() => setScreen({ name: 'team', page: 'trip' })}
      />
    );
  }
  if (screen.name === 'sandbox') {
    const { back } = screen;
    const to = back && wayBack(back, !!live);
    return <SandboxScreen key={fieldTurn} library={lib} settings={settings} onSettings={updateSettings} start={screen.open} up={to ? { to, go: () => setScreen(back) } : undefined} onPlans={(from) => setScreen({ name: 'plans', from })} />;
  }
  if (screen.name === 'plans') {
    return <PlansScreen key={screen.from?.id} from={screen.from} get={screen.get} name={settings.myName} onOpen={(id, change) => void openPlan(id, change)} onSignIn={() => setScreen({ name: 'team' })} />;
  }
  if (screen.name === 'event') {
    return (
      <EventScreen
        eventId={screen.id}
        onLayout={onLayout}
        onTrack={(tourId) => setScreen({ name: 'track', start: tourId ? { name: 'tour', id: tourId } : { name: 'home' }, title: 'Scout' })}
        onStats={(tourId, tab) => setScreen({ name: 'track', start: { name: 'stats', tab: tab === 'teams' ? 'teams' : tab, tourId }, title: 'Stats' })}
        onRosters={() => setScreen({ name: 'rosters' })}
        onBuild={() => setScreen({ name: 'layouts' })}
        onBack={() => setScreen({ name: 'home' })}
      />
    );
  }
  if (screen.name === 'team') {
    return <TeamScreen page={screen.page ?? 'trip'} onPage={(page) => setScreen({ name: 'team', page })} first={teamAsk} onMe={(me) => {
      const news = fromTeam(settings, me);
      if (news) updateSettings(news);
    }} />;
  }
  if (screen.name === 'rosters') {
    return <RostersScreen onTeamPage={(team) => setScreen({ name: 'teams', team })} />;
  }
  if (screen.name === 'teams') {
    return <TeamsScreen key={`${screen.team} ${screen.player}`} start={screen.team} player={screen.player} />;
  }
  if (screen.name === 'rules') {
    return <RulesScreen />;
  }
  return (
    <Home
      live={!!live}
      events={{
        onLayout,
        onTrack: (tourId) => setScreen({ name: 'track', start: tourId ? { name: 'tour', id: tourId } : { name: 'home' }, title: 'Scout' }),
        onTeam: (key) => setScreen({ name: 'track', start: { name: 'team', team: key }, title: 'Stats' }),
        onBuild: () => setScreen({ name: 'layouts' }),
        onEvent: (id) => setScreen({ name: 'event', id }),
        onStats: (tourId, tab) => setScreen({ name: 'track', start: { name: 'stats', tab, tourId }, title: 'Stats' }),
        onSandbox: (open) => setScreen({ name: 'sandbox', open: open ?? 'last' }),
        onField: (id) => void openField(id, 'walk'),
        onMatch: (id) => setScreen({ name: 'track', start: { name: 'match', id, back: { name: 'home' } }, title: 'Scout' }),
        onRules: () => setScreen({ name: 'rules' }),
        onRosters: () => setScreen({ name: 'rosters' }),
        onTrip: () => setScreen({ name: 'team', page: 'trip' }),
      }} />
  );
  }
}
