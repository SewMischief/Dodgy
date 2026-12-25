import { lazy, Suspense, useContext, useState, type ReactNode } from 'react';
import type { NoteAuthor, Settings } from '../lib/types';
import { LOOKS, lookById } from '../lib/look';
import { palette } from '../lib/library';
import PageTools, { ThemeContext } from './PageTools';
import HomeButton from './HomeButton';
import BackupPanel, { type Restore } from './BackupPanel';
import { SOLO } from '../lib/solo';
import { SIZES, loadSize, miniOn, saveMiniSize, setMiniOn } from './MiniFrame';
import { setSoundOn, soundOn } from '../sandbox/sound';
import { loadSpots, saveSpots } from '../sandbox/ArrangeControls';
import { DEFAULT_SETTINGS as D } from '../lib/types';
import { LAYERS, layerShown, shows } from '../lib/marks';

/** Imports, voice clips, the physics deck, and data moves: Dodgy's own, so Field Day never ships them. */
const DevicePanels = import.meta.env.MODE === 'field' ? null : lazy(() => import('./DevicePanels'));

const SIZE_NAMES = ['Big', 'Medium', 'Small'];
const SHOWS: Array<['zones' | 'names', string]> = [
  ['zones', 'Show zones'],
  ['names', 'Show bunker names'],
];
const same = (a: string | undefined, b: string) => (a ?? '').toLowerCase() === b.toLowerCase();
const height = (h: number) => Math.round(Math.max(4.5, Math.min(7.5, h)) * 12) / 12;
const feet = (h: number) => `${Math.floor(h + 1e-6)}′${Math.round((h - Math.floor(h + 1e-6)) * 12)}″`;

/** One setting. Ones still on the app's default say so in gray (Goldy's pick E, Dec 12), so changed ones stand out. */
function Row({ label, def, children }: { label: string; def: boolean; children: ReactNode }) {
  return (
    <div className="menu-row pf-row">
      <span>
        {label}
        {def && <span className="pf-def"> (default)</span>}
      </span>
      {children}
    </div>
  );
}
function Check({ label, on, def, set }: { label: string; on: boolean; def: boolean; set: (on: boolean) => void }) {
  return (
    <Row label={label} def={on === def}>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} aria-label={label} />
    </Row>
  );
}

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
  const [moved, setMoved] = useState(() => Object.keys(loadSpots()).length > 0);

  const [restore, setRestore] = useState<Restore | null>(null);

  const name = settings.myName ?? '';
  const initialsOf = (n: string) => n.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 3).toUpperCase();

  return (
    <div className="home library-home profile-home">
      <header className="home-head">
        <div className="brand">
          <HomeButton />
          <div>
            <h1>{name.trim() ? name.trim() : 'Your profile'}</h1>
            <p className="muted">Your own settings, plus Back up and Update for this device. They stay on this device: each iPad or iPhone has its own profile.</p>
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
          {/* Field Day has no team notes to sign. */}
          {!SOLO && (<>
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
          </>)}
        </section>

        {DevicePanels ? <Suspense fallback={null}><DevicePanels /></Suspense> : <BackupPanel restore={restore} setRestore={setRestore} />}

        <section className="lib-panel pf-themes">
          <h2>Look</h2>
          <div className="pf-theme-grid">
            {LOOKS.map((l) => (
              <button key={l.id} className={'theme-choice' + (l.id === cur.id ? ' on' : '')} onClick={() => setTheme(l.id)} aria-pressed={l.id === cur.id}>
                <span className="theme-swatch" style={{ background: `linear-gradient(135deg, ${l.body} 0 50%, ${l.cap} 50% 100%)` }} />
                <span className="theme-text">
                  <b>{l.icon} {l.name}</b>
                  {l.id === LOOKS[0].id && <span>(default)</span>}
                </span>
              </button>
            ))}
          </div>
          <label className="dm-row theme-colors">
            <span>Bunker colors match theme</span>
            <input type="checkbox" className="dm-switch" checked={!!settings.themeColors} onChange={(e) => onSettings({ themeColors: e.target.checked })} />
          </label>
          <Row label="Bunker colors" def={!settings.bodyColor || (same(settings.bodyColor, cur.body) && same(settings.capColor, cur.cap))}>
            <span className="row gap">
              <input type="color" value={palette.body} onChange={(e) => onSettings({ bodyColor: e.target.value })} aria-label="Body color" />
              <input type="color" value={palette.cap} onChange={(e) => onSettings({ capColor: e.target.value })} aria-label="Top and end color" />
            </span>
          </Row>
        </section>

        <section className="lib-panel">
          <h2>Build</h2>
          <Check label="Snap bunker corners to lines" on={settings.snap} def={D.snap} set={(snap) => onSettings({ snap })} />
          <Check label="Mirror (place both sides at once)" on={settings.mirror} def={D.mirror} set={(mirror) => onSettings({ mirror })} />
          <Check label="Show bunker codes" on={settings.showCodes} def={D.showCodes} set={(showCodes) => onSettings({ showCodes })} />
          <Check label="Color each bunker type differently (2D)" on={settings.colorByType} def={D.colorByType} set={(colorByType) => onSettings({ colorByType })} />
          <Check label="Delete the field photo after saving" on={!settings.keepPhotoAfterSave} def={true} set={(on) => onSettings({ keepPhotoAfterSave: !on })} />
        </section>

        <section className="lib-panel">
          <h2>Plan and Review</h2>
          {LAYERS.map((l) => (
            <Check key={l.id} label={'Show ' + l.name.toLowerCase()} on={layerShown(settings, l.id)} def={false} set={(on) => onSettings({ layers: { ...settings.layers, [l.id]: on } })} />
          ))}
          {SHOWS.map(([k, label]) => (
            <Check key={k} label={label} on={shows(settings, k)} def={true} set={(on) => onSettings({ show: { ...settings.show, [k]: on } })} />
          ))}
          <Check label="Sun shadows on the 2D field" on={!!settings.sunShadows2d} def={false} set={(sunShadows2d) => onSettings({ sunShadows2d })} />
          <Row label="Sun" def={!settings.sun}>
            {settings.sun ? <button className="btn" onClick={() => onSettings({ sun: undefined })}>↺ Use the theme's sun</button> : <span className="muted">The theme's own</span>}
          </Row>
        </section>

        <section className="lib-panel pf-play">
          <h2>3D and Play</h2>
          <Row label="Player height" def={settings.personHeight === D.personHeight}>
            <span className="row gap pf-step">
              <button className="btn" aria-label="Shorter" onClick={() => onSettings({ personHeight: height(settings.personHeight - 1 / 12) })}>−</button>
              <b>{feet(settings.personHeight)}</b>
              <button className="btn" aria-label="Taller" onClick={() => onSettings({ personHeight: height(settings.personHeight + 1 / 12) })}>+</button>
            </span>
          </Row>
          <Check label="Bunker shadows" on={settings.shadows} def={D.shadows} set={(shadows) => onSettings({ shadows })} />
          <Check label="Minimap" on={mini} def={true} set={(on) => { setMiniOn(on); setMini(on); }} />
          <Row label="Minimap size" def={miniSize === 0}>
            <span className="row gap">
              {SIZES.map((_, i) => (
                <button key={i} className={'btn seg' + (i === miniSize ? ' on' : '')} onClick={() => { saveMiniSize(i); setMiniSize(i); }}>{SIZE_NAMES[i]}</button>
              ))}
            </span>
          </Row>
          <Check label="Shot sound" on={sound} def={true} set={(on) => { setSoundOn(on); setSound(on); }} />
          <Row label="Play controls" def={!moved}>
            {moved ? <button className="btn" onClick={() => { saveSpots({}); setMoved(false); }}>↺ Put back in the usual spots</button> : <span className="muted">Usual spots</span>}
          </Row>
        </section>
      </div>
    </div>
  );
}
