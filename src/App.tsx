import { useEffect, useState } from 'react';
import type { BunkerType, Settings, ViewStyle } from './lib/types';
import { DEFAULT_SETTINGS } from './lib/types';
import { setPalette } from './lib/library';
import { lookById, setLook } from './lib/look';
import { ThemeContext } from './components/PageTools';
import { fixWorldCupCans, seedWorldCup } from './lib/seed';
import { loadLibrary, loadSettings, requestPersistence, saveLibrary, saveSettings } from './lib/store';
import Home from './components/Home';
import Editor from './components/Editor';
import LibraryScreen from './components/LibraryScreen';
import RulesScreen from './components/RulesScreen';
import TrackApp, { savedTrackScreen } from './track/TrackApp';

type Screen = { name: 'home' } | { name: 'editor'; id: string; walk?: boolean } | { name: 'library' } | { name: 'track' } | { name: 'rules' };

export default function App() {
  const [library, setLibrary] = useState<BunkerType[] | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  useEffect(() => {
    void (async () => {
      const [lib, s0] = await Promise.all([loadLibrary(), loadSettings()]);
      let s = s0;
      // A ready-made World Cup layout, added once.
      if (!s.seeded?.includes('worldcup')) {
        await seedWorldCup();
        s = { ...s, seeded: [...(s.seeded ?? []), 'worldcup', 'worldcup-cans'] };
        void saveSettings(s);
      } else if (!s.seeded.includes('worldcup-cans')) {
        await fixWorldCupCans();
        s = { ...s, seeded: [...s.seeded, 'worldcup-cans'] };
        void saveSettings(s);
      }
      // Candy was replaced by Desert: switch to it, with Desert's bunker colors.
      if (s.viewStyle === ('candy' as string)) {
        const d = lookById('desert');
        s = { ...s, viewStyle: d.id, bodyColor: d.body, capColor: d.cap };
        void saveSettings(s);
      }
      setSettings(s);
      setLibrary(lib);
      void requestPersistence();
      const last = sessionStorage.getItem('dodgy:lastScreen');
      // Match tracking reopens exactly where it was, even after Safari was closed.
      if (savedTrackScreen()) setScreen({ name: 'track' });
      else if (last) {
        try {
          setScreen(JSON.parse(last));
        } catch {
          /* ignore */
        }
      }
    })();
  }, []);

  useEffect(() => {
    sessionStorage.setItem('dodgy:lastScreen', JSON.stringify(screen));
  }, [screen]);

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
  setLook(settings.viewStyle);

  if (!library) return <div className="loading">Loading Dodgy…</div>;

  const theme = {
    theme: settings.viewStyle,
    // A theme also sets the bunker colors; the color picker can still change them afterward.
    setTheme: (id: ViewStyle) => {
      const l = lookById(id);
      updateSettings({ viewStyle: l.id, bodyColor: l.body, capColor: l.cap });
    },
  };
  const lib = library;
  return <ThemeContext.Provider value={theme}>{page()}</ThemeContext.Provider>;

  function page() {

  if (screen.name === 'editor') {
    return (
      <Editor
        key={screen.id}
        layoutId={screen.id}
        walk={screen.walk}
        onSection={(walk) => setScreen({ name: 'editor', id: screen.id, walk })}
        library={lib}
        settings={settings}
        onSettings={updateSettings}
        onBack={() => setScreen({ name: 'home' })}
      />
    );
  }
  if (screen.name === 'track') {
    return <TrackApp library={lib} onExit={() => setScreen({ name: 'home' })} />;
  }
  if (screen.name === 'library') {
    return <LibraryScreen library={lib} onChange={updateLibrary} onBack={() => setScreen({ name: 'home' })} />;
  }
  if (screen.name === 'rules') {
    return <RulesScreen onBack={() => setScreen({ name: 'home' })} />;
  }
  return (
    <Home
      onOpen={(id) => setScreen({ name: 'editor', id })}
      onLibrary={() => setScreen({ name: 'library' })}
      onTrack={() => setScreen({ name: 'track' })}
      onRules={() => setScreen({ name: 'rules' })}
    />
  );
  }
}
