import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { BunkerType, Settings, ViewStyle } from '../lib/types';
import { DEFAULT_SETTINGS } from '../lib/types';
import { DEFAULT_LIBRARY, setPalette } from '../lib/library';
import { lookById, setLook, themePick } from '../lib/look';
import { loadLibrary, loadSettings, requestPersistence, saveLibrary, saveSettings } from '../lib/store';
import { ThemeContext, useFontPick } from '../components/PageTools';
import { defaultIn, defaultLayoutId } from '../lib/defaultLayout';
import { lastField, listFields, rememberField } from '../sandbox/store';
import SandboxScreen from '../sandbox/SandboxScreen';
import VersionTag from '../components/VersionTag';
import DodgyMenu, { DodgyNavContext, type GoKey } from '../components/DodgyMenu';
import { addExamples, examples } from './exampleStore';
import { couldNotRead, maySave } from '../lib/unread';
import { useToast } from '../components/Sheet';
import { onNotSaved } from '../lib/notSaved';
import { LIBRARY_PAGE } from '../lib/solo';
import { shownSettings } from './hides';

// The pages behind App settings, the same ones Dodgy has (Goldy, Dec 24). They load when they open.
const LibraryScreen = lazy(() => import('../components/LibraryScreen'));
const RulesScreen = lazy(() => import('../components/RulesScreen'));
const ProfileScreen = lazy(() => import('../components/ProfileScreen'));

type Page = 'sandbox' | 'library' | 'rules' | 'profile';

/** New visitors start in Lodge by day, Dodgy's own default (Goldy's pick J). */
const FIRST: Partial<Settings> = (() => {
  const l = lookById('lodgeday');
  return { viewStyle: l.id, bodyColor: l.body, capColor: l.cap };
})();

/**
 * The public field program (Goldy, Dec 17): Dodgy's Fields on its own. Build a layout, walk it, plan it, and play on it.
 * It has Fields' own menus and settings pages. Nothing about a team loads: no events, rosters, scouting, or one-time
 * data steps, only the example layouts (./examples).
 */
export default function FieldApp() {
  const [library, setLibrary] = useState<BunkerType[] | null>(null);
  const [savedSettings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const settings = useMemo(() => shownSettings(savedSettings), [savedSettings]);
  const fontPick = useFontPick();
  const [note, showNote] = useToast();
  useEffect(() => onNotSaved(showNote), []);
  const [page, setPage] = useState<Page>('sandbox');
  /** Home is showing, not a field. */
  const [home, setHome] = useState(false);
  /** Where Fields opens, and a count so asking for it again while it's open still goes there. */
  const [fields, setFields] = useState<{ open: 'last' | 'shelf'; n: number }>({ open: 'last', n: 0 });

  useEffect(() => {
    void (async () => {
      try {
        const [lib, s] = await Promise.all([loadLibrary(), loadSettings()]);
        await addExamples().catch(() => {});
        // Opens on the default layout when one is picked, else on the last field, like Dodgy's Fields.
        const def = defaultIn((await listFields()).free, defaultLayoutId(), null)?.id;
        if (def && lastField()?.id !== def) rememberField(def, 'walk');
        setSettings(s.viewStyle ? s : { ...s, ...FIRST });
        setLibrary(LIBRARY_PAGE ? lib : DEFAULT_LIBRARY);
      } catch {
        couldNotRead();
        setSettings({ ...DEFAULT_SETTINGS, ...FIRST });
        setLibrary(DEFAULT_LIBRARY);
      }
      void requestPersistence();
    })();
  }, []);

  const updateSettings = (patch: Partial<Settings>) => {
    const keep = maySave('Field Day', showNote);
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (keep) void saveSettings(next);
      return next;
    });
  };
  const updateLibrary = (lib: BunkerType[]) => {
    setLibrary(lib);
    if (maySave('Field Day', showNote)) void saveLibrary(lib);
  };
  const goFields = () => {
    setFields((f) => ({ open: 'shelf', n: f.n + 1 }));
    setPage('sandbox');
  };
  const go = (k: GoKey) => (k === 'library' || k === 'rules' || k === 'profile' ? setPage(k) : goFields());
  const goHome = goFields;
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
        <div className="app-shell" data-home={page === 'sandbox' && home ? 'lodge-day' : undefined}>
          <DodgyNavContext.Provider value={{ current: page === 'sandbox' && home ? 'start' : page, go, settings, onSettings: updateSettings }}>
            <DodgyMenu />
            <VersionTag />
            <div className="startup-said" role="status">{note}</div>
            <div className="app-main">
              <div className="app-page">
                <Suspense fallback={<div className="loading">Loading…</div>}>
                  {page === 'library' ? (
                    <LibraryScreen library={library} onChange={updateLibrary} back="Fields" onBack={goHome} />
                  ) : page === 'rules' ? (
                    <RulesScreen />
                  ) : page === 'profile' ? (
                    <ProfileScreen settings={settings} onSettings={updateSettings} />
                  ) : (
                    <SandboxScreen key={fields.n} library={library} settings={settings} onSettings={updateSettings} start={fields.open} examples={examples} onHome={setHome} />
                  )}
                </Suspense>
              </div>
            </div>
          </DodgyNavContext.Provider>
        </div>
    </ThemeContext.Provider>
  );
}
