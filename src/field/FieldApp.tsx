import { useEffect, useState } from 'react';
import type { BunkerType, Settings, ViewStyle } from '../lib/types';
import { DEFAULT_SETTINGS } from '../lib/types';
import { DEFAULT_LIBRARY, setPalette } from '../lib/library';
import { lookById, setLook, themePick } from '../lib/look';
import { loadLibrary, loadSettings, requestPersistence, saveSettings } from '../lib/store';
import { ThemeContext, useFontPick } from '../components/PageTools';
import { defaultIn, defaultLayoutId } from '../lib/defaultLayout';
import { lastField, listSandbox, rememberField } from '../sandbox/store';
import SandboxScreen from '../sandbox/SandboxScreen';
import VersionTag from '../components/VersionTag';
import { addExamples, examples } from './exampleStore';

/** New visitors start in Lodge by day, Dodgy's own default (Goldy's pick J). */
const FIRST: Partial<Settings> = (() => {
  const l = lookById('lodgeday');
  return { viewStyle: l.id, bodyColor: l.body, capColor: l.cap };
})();

/**
 * The public field program (Goldy, Dec 17): Dodgy's Fields on its own. Build a layout, walk it, plan it, and play on it.
 * Nothing else from Dodgy loads: no events, rosters, scouting, or one-time data steps,
 * only the example layouts (./examples).
 */
export default function FieldApp() {
  const [library, setLibrary] = useState<BunkerType[] | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const fontPick = useFontPick();

  useEffect(() => {
    void (async () => {
      try {
        const [lib, s] = await Promise.all([loadLibrary(), loadSettings()]);
        await addExamples().catch(() => {});
        // Opens on the default layout when one is picked, else on the last field, like Dodgy's Fields.
        const def = defaultIn(await listSandbox(), defaultLayoutId(), null)?.id;
        if (def && lastField()?.id !== def) rememberField(def, 'walk');
        setSettings(s.viewStyle ? s : { ...s, ...FIRST });
        setLibrary(lib);
      } catch {
        setSettings({ ...DEFAULT_SETTINGS, ...FIRST });
        setLibrary(DEFAULT_LIBRARY);
      }
      void requestPersistence();
    })();
  }, []);

  const updateSettings = (patch: Partial<Settings>) =>
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveSettings(next);
      return next;
    });
  const theme = {
    ...fontPick,
    theme: settings.viewStyle,
    setTheme: (id: ViewStyle) => updateSettings(themePick(id, settings)),
    themeColors: !!settings.themeColors,
    setThemeColors: (themeColors: boolean) => updateSettings({ themeColors }),
  };

  setPalette(settings.bodyColor, settings.capColor, settings.mirrorColors);
  setLook(settings.viewStyle);

  if (!library) return <div className="loading">Loading…</div>;
  return (
    <ThemeContext.Provider value={theme}>
      {/* "solo": Field Day has no side bar, so its pages keep their own Theme button (styles.css). */}
      <div className="app-shell solo">
        <VersionTag />
        <div className="app-main">
          <div className="solo-page">
            <SandboxScreen library={library} settings={settings} onSettings={updateSettings} start="last" onEventField={() => {}} examples={examples} />
          </div>
        </div>
      </div>
    </ThemeContext.Provider>
  );
}
