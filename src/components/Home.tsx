import { lazy, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { HomeTile, type TileSettings } from './HomeTile';
import { Sheet } from './Sheet';
import TeamCodeBox from './TeamCodeBox';
import type { Settings } from '../lib/types';
import { checkAppUpdate, onlineReady, syncAllLayouts, teamCodeOk } from '../lib/teamSync';
import PageTools, { ThemeContext } from './PageTools';
import { GuideButton } from './Guide';
import { RulebookIcon, SyncIcon } from './CornerIcons';
import { LOOKS, lookById } from '../lib/look';
import { homeIconSvg, type HomeIcon } from '../lib/homeIcons';
import { listEvents } from '../events/store';
import type { EventHomeProps } from './EventHome';

const EventHome = lazy(() => import('./EventHome'));

export type Section = 'build' | 'plan' | 'review' | 'play' | 'scout' | 'stats' | 'library' | 'archive';

const TILES: { id: Section; icon: HomeIcon; title: string; sub: string}[] = [
  { id: 'build', icon: 'build', title: 'Build', sub: 'Layouts, rosters, teams, bunkers' },
  { id: 'plan', icon: 'play', title: 'Plan', sub: 'Add layers: lanes, bounces, breakouts, names' },
  { id: 'review', icon: 'review', title: 'Review', sub: 'View only: layers, player, 3D walk' },
  { id: 'scout', icon: 'scout', title: 'Track', sub: 'Track us and other teams, live' },
  { id: 'stats', icon: 'stats', title: 'Stats', sub: 'Heat maps, K/D, % points played' },
  { id: 'library', icon: 'library', title: 'Library', sub: 'Teams, rosters, kits, staff, templates' },
  { id: 'archive', icon: 'archive', title: 'Archive', sub: 'Closed events, packed small' },
];


/** The home page: big buttons in the order the team works; logo, Sync, ? and Rules top left; themes top right. */
export default function Home({ onSection, onTile, onRules, settings, onSettings, events: ev }: { onSection: (s: Section) => void; onTile: (where: TileSettings['opens'], tourId?: string) => void; onRules: () => void; settings: Settings; onSettings: (p: Partial<Settings>) => void; events: Omit<EventHomeProps, 'theme'> }) {
  // Home follows the current event, with the Sandbox beside it. (The old section tiles stay below as a fallback.)
  const [hasEvents, setHasEvents] = useState<boolean | null>(null);
  useEffect(() => void listEvents().then((l) => setHasEvents(l.length > 0)), []);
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
        {/* Top-left row, all the same size as the logo: logo, Sync, ? guide, Rulebook. */}
        <div className="corner-row">
          <h1 className="brand-mark">
            <img className="brand-logo" src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="Dodgy" width={64} height={64} />
          </h1>
          <button className="btn big-sq sync-btn" disabled={syncing || !onlineReady()} title={onlineReady() ? 'Sync team notes' : 'Sync is saved for later'} aria-label="Sync" onClick={() => void sync()}>
            <span className={syncing ? 'spin' : ''}><SyncIcon /></span>
            <span className="sq-label">{syncing ? 'Syncing' : 'Sync'}</span>
          </button>
          <GuideButton big />
          <button className="btn big-sq rules-btn" onClick={onRules} aria-label="Rulebook" title="Rulebook">
            <RulebookIcon />
            <span className="sq-label">Rules</span>
          </button>
        </div>
        <PageTools page="home" noTheme />
        {/* Upper right: one square per theme, same size as the logo. */}
        <div className="theme-corner" role="group" aria-label="Themes">
          {LOOKS.map((l) => (
            <button
              key={l.id}
              className={'btn big-sq theme-sq' + (l.id === cur ? ' on' : '')}
              onClick={() => setTheme(l.id)}
              aria-label={l.name + ' theme' + (l.id === cur ? ' (in use)' : '')}
              style={{ background: `linear-gradient(135deg, ${l.body} 0 50%, ${l.cap} 50% 100%)` }}
            >
              <span className="theme-sq-icon" aria-hidden>{l.id === 'standard' ? '🏟️' : l.icon}</span>
              <span className="theme-sq-name">{l.name}</span>
            </button>
          ))}
        </div>
      </header>

      {hasEvents !== null ? (
        <>
          <Suspense fallback={<div className="ev-home" />}>
            <EventHome theme={cur} {...ev} />
          </Suspense>
          {/* The dock: every section, one tap away. */}
          <nav className="ev-dock" aria-label="Sections">
            {TILES.map((t) => (
              <button key={t.id} className="btn ev-dock-btn" onClick={() => onSection(t.id)}>
                <Icon icon={t.icon} />
                <b>{t.title}</b>
              </button>
            ))}
          </nav>
        </>
      ) : hasEvents === false ? (
      <div className="menu-main six">
          {TILES.map((t) => (
            <button key={t.id} className="menu-tile" onClick={() => onSection(t.id)}>
              <Icon icon={t.icon} />
              <span className="menu-text">
                <b>{t.title}</b>
                <span>{t.sub}</span>
              </span>
            </button>
          ))}
          <HomeTile onOpen={onTile} />
        </div>
      ) : null}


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
