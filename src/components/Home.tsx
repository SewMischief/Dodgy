import { useContext, useRef, useState } from 'react';
import { Sheet } from './Sheet';
import TeamCodeBox from './TeamCodeBox';
import type { Settings } from '../lib/types';
import { checkAppUpdate, onlineReady, syncAllLayouts, teamCodeOk } from '../lib/teamSync';
import PageTools, { ThemeContext } from './PageTools';
import { LOOKS, lookById } from '../lib/look';
import { homeIconSvg, type HomeIcon } from '../lib/homeIcons';

export type Section = 'build' | 'plan' | 'study' | 'play' | 'scout' | 'stats';

const TILES: { id: Section; icon: HomeIcon; title: string; sub: string}[] = [
  { id: 'build', icon: 'build', title: 'Build', sub: 'Layouts, rosters, teams, bunkers' },
  { id: 'plan', icon: 'play', title: 'Plan', sub: 'Add layers: lanes, bounces, breakouts, names' },
  { id: 'study', icon: 'study', title: 'Study', sub: 'View only: layers, player, 3D walk' },
  { id: 'scout', icon: 'scout', title: 'Track', sub: 'Track us and other teams, live' },
  { id: 'stats', icon: 'stats', title: 'Stats', sub: 'Heat maps, K/D, % points played' },
];


/** The home page: big buttons in the order the team works, and the themes as posters along the bottom. */
export default function Home({ onSection, onRules, settings, onSettings }: { onSection: (s: Section) => void; onRules: () => void; settings: Settings; onSettings: (p: Partial<Settings>) => void }) {
  const [syncing, setSyncing] = useState(false);
  const [askCode, setAskCode] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef(0);
  const say = (t: string) => {
    setNote(t);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 4000);
  };

  // Sync: bring in every team note teammates wrote, send ours, and check for a newer app.
  const sync = async (team = settings.team) => {
    if (!onlineReady()) return say("Online isn't set up yet");
    if (!teamCodeOk(team)) return setAskCode(true);
    if (!settings.online) onSettings({ online: true });
    setSyncing(true);
    try {
      const r = await syncAllLayouts(team!);
      const parts = [r.got ? `${r.got} new from the team` : '', r.sent ? `${r.sent} sent` : ''].filter(Boolean);
      say(parts.length ? `Synced: ${parts.join(', ')}` : 'Synced. Everyone is up to date.');
      await checkAppUpdate();
    } catch (e) {
      say(e instanceof Error && e.message === 'offline' ? 'No internet right now. Try Sync again when you are connected.' : "Couldn't sync. Check the team code in Notes.");
    } finally {
      setSyncing(false);
    }
  };

  const { theme, setTheme } = useContext(ThemeContext);
  const cur = lookById(theme).id;
  const Icon = ({ icon }: { icon: HomeIcon }) => <span className="menu-icon" aria-hidden dangerouslySetInnerHTML={{ __html: homeIconSvg(icon, cur) }} />;
  return (
    <div className="menu">
      <header className="menu-head">
        <div className="brand">
          <h1 className="brand-mark">
            <img className="brand-logo" src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="Dodgy" width={64} height={64} />
          </h1>
          <p className="muted">Seattle Uprising</p>
        </div>
        <span className="menu-tools">
          <button className="btn tool-btn sync-btn" disabled={syncing || !onlineReady()} title={onlineReady() ? 'Sync team notes' : 'Sync is saved for later'} onClick={() => void sync()}>
            <span className={syncing ? 'spin' : ''}>🔄</span> {syncing ? 'Syncing…' : 'Sync'}
          </button>
          <button className="btn tool-btn" onClick={onRules}>📖 Rulebook</button>
          <PageTools page="menu" noTheme />
        </span>
      </header>

      <div className="menu-main">
        {TILES.map((t) => (
          <button key={t.id} className="menu-tile" onClick={() => onSection(t.id)}>
            <Icon icon={t.icon} />
            <span className="menu-text">
              <b>{t.title}</b>
              <span>{t.sub}</span>
            </span>
          </button>
        ))}
      </div>

      <section className="menu-shelf" aria-label="Themes">
        <h2>Themes</h2>
        <div className="menu-posters">
          {LOOKS.map((l) => (
            <button key={l.id} className={'poster' + (l.id === cur ? ' on' : '')} onClick={() => setTheme(l.id)} aria-label={l.name + ' theme' + (l.id === cur ? ' (now showing)' : '')}>
              <img src={import.meta.env.BASE_URL + 'posters/' + l.id + '.jpg'} alt="" />
              {l.id === cur && <span className="poster-now">NOW SHOWING</span>}
            </button>
          ))}
        </div>
      </section>

      {askCode && (
        <Sheet title="Sync with the team" onClose={() => setAskCode(false)}>
          <TeamCodeBox
            team={settings.team}
            action="Use this code and sync"
            onBack={() => setAskCode(false)}
            onUse={(c) => {
              onSettings({ online: true, team: c });
              setAskCode(false);
              void sync(c);
            }}
          />
        </Sheet>
      )}
      {note && <div className="toast">{note}</div>}
    </div>
  );
}
