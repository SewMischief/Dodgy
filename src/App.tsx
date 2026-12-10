import { useEffect, useState } from 'react';
import type { BunkerType, Settings } from './lib/types';
import { DEFAULT_SETTINGS } from './lib/types';
import { setPalette } from './lib/library';
import { setLook } from './lib/look';
import { loadLibrary, loadSettings, requestPersistence, saveLibrary, saveSettings } from './lib/store';
import Home from './components/Home';
import Editor from './components/Editor';
import LibraryScreen from './components/LibraryScreen';
import RulesScreen from './components/RulesScreen';
import TrackApp, { savedTrackScreen } from './track/TrackApp';

type Screen = { name: 'home' } | { name: 'editor'; id: string } | { name: 'library' } | { name: 'track' } | { name: 'rules' };

export default function App() {
  const [library, setLibrary] = useState<BunkerType[] | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  useEffect(() => {
    void (async () => {
      const [lib, s] = await Promise.all([loadLibrary(), loadSettings()]);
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

  if (screen.name === 'editor') {
    return (
      <Editor
        key={screen.id}
        layoutId={screen.id}
        library={library}
        settings={settings}
        onSettings={updateSettings}
        onBack={() => setScreen({ name: 'home' })}
      />
    );
  }
  if (screen.name === 'track') {
    return <TrackApp library={library} onExit={() => setScreen({ name: 'home' })} />;
  }
  if (screen.name === 'library') {
    return <LibraryScreen library={library} onChange={updateLibrary} onBack={() => setScreen({ name: 'home' })} />;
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
      viewStyle={settings.viewStyle}
      onViewStyle={(v) => updateSettings({ viewStyle: v })}
    />
  );
}
