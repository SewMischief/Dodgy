import { useContext, useState } from 'react';
import type { NoteAuthor, Settings } from '../lib/types';
import { LOOKS, lookById } from '../lib/look';
import { palette } from '../lib/library';
import PageTools, { ThemeContext } from './PageTools';
import HomeButton from './HomeButton';
import { SIZES, loadSize, miniOn, saveMiniSize, setMiniOn } from './MiniFrame';
import { setSoundOn, soundOn } from '../sandbox/sound';
import { saveSpots } from '../sandbox/ArrangeControls';

const SIZE_NAMES = ['Big', 'Medium', 'Small'];

/**
 * Your profile (Goldy, Dec 12): tap the logo on the side bar. One page with your name and your own settings.
 * No accounts yet, so the profile lives on this iPad or iPhone; each device has its own.
 */
export default function ProfileScreen({ settings, onSettings }: { settings: Settings; onSettings: (p: Partial<Settings>) => void }) {
  const { theme, setTheme } = useContext(ThemeContext);
  const cur = lookById(theme);
  const me: NoteAuthor = settings.me ?? { initials: '', staff: false, number: '' };
  const setMe = (p: Partial<NoteAuthor>) => onSettings({ me: { ...me, ...p } });
  // These three are kept on the device by the 3D view itself; the page reads and writes the same spots.
  const [mini, setMini] = useState(miniOn);
  const [miniSize, setMiniSize] = useState(loadSize);
  const [sound, setSound] = useState(soundOn);
  const [reset, setReset] = useState(false);

  const name = settings.myName ?? '';
  const initialsOf = (n: string) => n.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 3).toUpperCase();

  return (
    <div className="home library-home profile-home">
      <header className="home-head">
        <div className="brand">
          <HomeButton />
          <div>
            <h1>{name.trim() ? name.trim() : 'Your profile'}</h1>
            <p className="muted">Your own settings. They stay on this device: each iPad or iPhone has its own profile.</p>
          </div>
        </div>
        <span className="home-tools">
          <PageTools page="profile" noTheme />
        </span>
      </header>

      <div className="pf-body">
        <section className="lib-panel pf-me">
          <h2>You</h2>
          <label className="pf-field">
            <span>Name</span>
            <input
              className="text-input"
              value={name}
              placeholder="Your name"
              onChange={(e) => {
                const v = e.target.value;
                // Initials follow the name until you change them yourself.
                const follow = !me.initials || me.initials === initialsOf(name);
                onSettings(follow ? { myName: v, me: { ...me, initials: initialsOf(v) } } : { myName: v });
              }}
            />
          </label>
          <label className="pf-field">
            <span>Initials on team notes</span>
            <input className="text-input pf-short" value={me.initials} maxLength={4} onChange={(e) => setMe({ initials: e.target.value.toUpperCase() })} />
          </label>
          <div className="pf-field">
            <span>I'm</span>
            <div className="row gap">
              <button className={'btn seg' + (!me.staff ? ' on' : '')} onClick={() => setMe({ staff: false })}>A player</button>
              <button className={'btn seg' + (me.staff ? ' on' : '')} onClick={() => setMe({ staff: true })}>Staff</button>
            </div>
          </div>
          {!me.staff && (
            <label className="pf-field">
              <span>Jersey number</span>
              <input className="text-input pf-short" inputMode="numeric" value={me.number ?? ''} maxLength={3} onChange={(e) => setMe({ number: e.target.value.replace(/\D/g, '') })} />
            </label>
          )}
        </section>

        <section className="lib-panel pf-themes">
          <h2>Look</h2>
          <div className="pf-theme-grid">
            {LOOKS.map((l) => (
              <button key={l.id} className={'theme-choice' + (l.id === cur.id ? ' on' : '')} onClick={() => setTheme(l.id)} aria-pressed={l.id === cur.id}>
                <span className="theme-swatch" style={{ background: `linear-gradient(135deg, ${l.body} 0 50%, ${l.cap} 50% 100%)` }} />
                <span className="theme-text">
                  <b>{l.icon} {l.name}</b>
                </span>
              </button>
            ))}
          </div>
          <div className="pf-field">
            <span>Bunker colors</span>
            <span className="row gap">
              <input type="color" value={palette.body} onChange={(e) => onSettings({ bodyColor: e.target.value })} aria-label="Body color" />
              <input type="color" value={palette.cap} onChange={(e) => onSettings({ capColor: e.target.value })} aria-label="Top and end color" />
            </span>
          </div>
        </section>

        <section className="lib-panel pf-play">
          <h2>3D and Play</h2>
          <label className="menu-row">
            <span>Minimap</span>
            <input type="checkbox" checked={mini} onChange={(e) => { setMiniOn(e.target.checked); setMini(e.target.checked); }} />
          </label>
          <div className="menu-row">
            <span>Minimap size</span>
            <span className="row gap">
              {SIZES.map((_, i) => (
                <button key={i} className={'btn seg' + (i === miniSize ? ' on' : '')} onClick={() => { saveMiniSize(i); setMiniSize(i); }}>{SIZE_NAMES[i]}</button>
              ))}
            </span>
          </div>
          <label className="menu-row">
            <span>Shot sound</span>
            <input type="checkbox" checked={sound} onChange={(e) => { setSoundOn(e.target.checked); setSound(e.target.checked); }} />
          </label>
          <label className="menu-row">
            <span>Bunker shadows</span>
            <input type="checkbox" checked={settings.shadows} onChange={(e) => onSettings({ shadows: e.target.checked })} />
          </label>
          <div className="menu-row">
            <span>Play controls</span>
            <button className="btn" disabled={reset} onClick={() => { saveSpots({}); setReset(true); }}>{reset ? '✓ Back in the usual spots' : '↺ Put back in the usual spots'}</button>
          </div>
        </section>

        <section className="lib-panel">
          <h2>Build</h2>
          <label className="menu-row">
            <span>Snap to the grid</span>
            <input type="checkbox" checked={settings.snap} onChange={(e) => onSettings({ snap: e.target.checked })} />
          </label>
          <label className="menu-row">
            <span>Mirror (place both sides at once)</span>
            <input type="checkbox" checked={settings.mirror} onChange={(e) => onSettings({ mirror: e.target.checked })} />
          </label>
          <label className="menu-row">
            <span>Show bunker codes</span>
            <input type="checkbox" checked={settings.showCodes} onChange={(e) => onSettings({ showCodes: e.target.checked })} />
          </label>
          <label className="menu-row">
            <span>Color each bunker type differently (2D)</span>
            <input type="checkbox" checked={settings.colorByType} onChange={(e) => onSettings({ colorByType: e.target.checked })} />
          </label>
        </section>
      </div>
    </div>
  );
}
