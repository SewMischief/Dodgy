import { useContext } from 'react';
import PageTools, { ThemeContext } from './PageTools';
import { LOOKS, lookById } from '../lib/look';
import { homeIconSvg, type HomeIcon } from '../lib/homeIcons';

export type Section = 'build' | 'plan' | 'study' | 'play' | 'scout' | 'stats';

const TILES: { id: Section; icon: HomeIcon; title: string; sub: string}[] = [
  { id: 'build', icon: 'build', title: 'Build', sub: 'Layouts, rosters, teams, bunkers' },
  { id: 'plan', icon: 'play', title: 'Plan', sub: 'Draw lanes, bounces, breakouts · 2D and 3D' },
  { id: 'study', icon: 'study', title: 'Study', sub: 'View only: layers, player, 3D walk' },
  { id: 'scout', icon: 'scout', title: 'Scout', sub: 'Track us and other teams, live' },
  { id: 'stats', icon: 'stats', title: 'Stats', sub: 'Heat maps, K/D, % points played' },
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
    </div>
  );
}
