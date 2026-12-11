import { useContext } from 'react';
import PageTools, { ThemeContext } from './PageTools';
import { LOOKS, lookById } from '../lib/look';
import { homeIconSvg, type HomeIcon } from '../lib/homeIcons';

export type Section = 'build' | 'study' | 'play' | 'scout' | 'stats';

const TILES: { id: Exclude<Section, 'stats'>; icon: HomeIcon; title: string; sub: string }[] = [
  { id: 'build', icon: 'build', title: 'Build', sub: 'Layouts and bunker library' },
  { id: 'study', icon: 'study', title: 'Study', sub: 'Lanes, bounces, 3D walk' },
  { id: 'play', icon: 'play', title: 'Play', sub: 'Our practice and games' },
  { id: 'scout', icon: 'scout', title: 'Scouting', sub: 'Other teams, live' },
];

/** The home page: big buttons in the order the team works, and the themes as posters along the bottom. */
export default function Home({ onSection, onRules }: { onSection: (s: Section) => void; onRules: () => void }) {
  const { theme, setTheme } = useContext(ThemeContext);
  const cur = lookById(theme).id;
  const Icon = ({ icon }: { icon: HomeIcon }) => <span className="menu-icon" aria-hidden dangerouslySetInnerHTML={{ __html: homeIconSvg(icon, cur) }} />;
  return (
    <div className="menu">
      <header className="menu-head">
        <div className="brand">
          <img src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" width={40} height={40} />
          <div>
            <h1>Dodgy</h1>
            <p className="muted">Seattle Uprising</p>
          </div>
        </div>
        <span className="menu-tools">
          <button className="btn tool-btn" onClick={onRules}>📖 Rulebook</button>
          <PageTools page="menu" />
        </span>
      </header>

      <div className="menu-main">
        <div className="menu-grid">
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
        <button className="menu-tile menu-stats" onClick={() => onSection('stats')}>
          <span className="menu-any">ANYTIME</span>
          <Icon icon="stats" />
          <span className="menu-text">
            <b>Stats</b>
            <span>Heat maps, K/D and % points played</span>
          </span>
        </button>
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
    </div>
  );
}
