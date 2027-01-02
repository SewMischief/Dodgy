import { nextSide, sideLabel } from '../lib/nameLabels';
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Mark, Settings } from '../lib/types';
import { authorsOf } from '../lib/layerShare';
import { BOUNCE_FPS, STD_PAINT } from '../physics/lanes';
import { nextBounce } from '../lib/laneLook';
import FloatCard from './FloatCard';
import { useFieldMenuSections } from '../sandbox/FieldMenu';
import { growOwner, mergeAdds } from '../lib/walkGrow';
import { Ic, LINE_ICON } from '../lib/lineIcons';
import { SOLO } from '../lib/solo';

/**
 * The field walk's options (Clear layout, Goldy Dec 11), in 2D and in 3D,
 * holding every walk option: what's shown (lanes, bounce shots, names...), what to draw, and view tools.
 * Small tiles with an icon over a word, like the side bar. Nothing animates.
 */
export interface WalkItem {
  key: string;
  label: string;
  icon: ReactNode;
  on?: boolean;
  /** The layer's own color, shown on the icon. */
  color?: string;
  onClick: () => void;
  disabled?: boolean;
}

export interface WalkSection {
  title: string;
  items: WalkItem[];
  /** More "+" tiles, for the menu only (never on the field): see arrangeMenu. */
  adds?: WalkItem[];
  /** More controls that open out of this section, inside the same card (Goldy: no new menus on screen). */
  extra?: ReactNode;
  /** What the open extra is called, for its "only this" switch (Goldy: fold the rest of the menu away while using it). */
  extraName?: string;
  /** A small card beside this section's tiles, which slide over to two across (Shot sim, Goldy's S-H), with its buttons under both. */
  card?: { body: ReactNode; below?: ReactNode };
}

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const svg = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    {d}
  </svg>
);

/** The menu's two section names (Goldy, Dec 19: "Show Layers", and "don't call these view, call them Options"). */
export const SHOW_LAYERS = 'Show Layers';
export const OPTIONS = 'Options';

export const WALK_ICON = {
  dot: (color: string) => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="7" fill={color} />
    </svg>
  ),
  plus: (color: string) => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill={color} />
      <path d="M12 7.5v9M7.5 12h9" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />
    </svg>
  ),
  zone: svg(<rect x="4" y="5" width="16" height="14" rx="2" strokeDasharray="3 3" />),
  names: svg(<><path d="M4 18l4.5-12L13 18M5.8 14h5.4" /><path d="M15 12.5a2.5 2.5 0 1 1 5 0V18M20 15.5c-3.5-.5-5 .2-5 1.3 0 1.4 2.6 1.6 5-.3" /></>),
  birdseye: svg(<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />),
  weather: svg(<><path d="M7 17h9a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.6A3.2 3.2 0 0 0 7 17z" /><path d="M4 21h9M15 21h3" /></>),
  sun: svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></>),
  minimap: svg(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M12 5v14" /><path d="M7 14l2-4 2 4z" /></>),
  picture: svg(<><path d="M4 7h3l2-3h6l2 3h3v13H4z" /><circle cx="12" cy="13" r="4" /></>),
  sight: svg(<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
  opp: svg(<><circle cx="5" cy="12" r="2.5" /><path d="M8 10.6L21 5v14L8 13.4" /></>),
  shoot: svg(<><circle cx="12" cy="12" r="6.5" /><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5" /></>),
  done: svg(<path d="M5 12l5 5 9-10" />),
  player: svg(<><circle cx="12" cy="4.5" r="2" /><path d="M12 7v7M12 14l-3.5 7M12 14l3.5 7M7 10l5-1.5 5 1.5" /></>),
  cone: svg(<><path d="M3 12l18-7M3 12l18 7" stroke="#ff3b30" /><path d="M3 12h18" /></>),
  heat: svg(<><circle cx="7" cy="12" r="2" fill="currentColor" /><path d="M11 7a7 7 0 0 1 0 10M15 4.5a11 11 0 0 1 0 15M19 2.5a14 14 0 0 1 0 19" /></>),
  shot: svg(<><circle cx="16" cy="12" r="4.5" /><path d="M3 9h6M2 12h7M3 15h6" /></>),
  sim: svg(<><path d="M21 4L3 12l18 8" /><circle cx="12.5" cy="12" r="1.7" fill="currentColor" /><circle cx="18" cy="12" r="1.7" fill="currentColor" /></>),
  bounceAt: svg(<><path d="M3 18h18" /><path d="M5 6l5 12 4-7 3 4" strokeDasharray="2 2.5" /></>),
  options: svg(<><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" fill="currentColor" /><circle cx="15" cy="12" r="2" fill="currentColor" /><circle cx="8" cy="18" r="2" fill="currentColor" /></>),
};

/** Phones start with the card folded into a chip, so it doesn't cover the field. The 2D card starts folded on
 * every device: open on an iPad it covered the left bunkers and the zoom buttons (review R2, Dec 16). */
const startOpen = () => typeof document === 'undefined' || !document.documentElement.classList.contains('phone');

/**
 * The walk options live in a floating card (Goldy's pick "B", Dec 11): drag it by its title anywhere,
 * – folds it into an "Options" chip whose dots show which layers are on. 2D and 3D each keep their own spot.
 */
export default function WalkColumn({ sections, className, where }: { sections: WalkSection[]; className?: string; where: '2d' | '3d' }) {
  // On Fields the one field menu holds these (Goldy's pick Menu-D).
  const inMenu = useFieldMenuSections('walk-' + where, sections);
  if (inMenu) return null;
  const showing = (sections.find((s) => s.title === SHOW_LAYERS)?.items ?? []).filter((i) => i.on);
  const chip = (
    <>
      <span className="fc-ic">{WALK_ICON.options}</span>
      <span className="fc-name">Options</span>
      {showing.length > 0 && (
        <span className="fc-dots" aria-label={showing.length + ' showing'}>
          {showing.slice(0, 6).map((i) => (
            <i key={i.key} style={{ background: i.color ?? 'var(--muted)' }} />
          ))}
        </span>
      )}
    </>
  );
  return (
    <FloatCard
      id={'walk-' + where + (where === '2d' ? '-v2' : '')}
      title="Options"
      chip={chip}
      start={{ open: where === '3d' && startOpen(), fx: 0, fy: 0 }}
      zoneClass={where === '2d' ? 'z-field' : 'z-3d'}
    >
      <WalkSections sections={sections} className={className} />
    </FloatCard>
  );
}

/** The options' sections as tiles, in the floating card or in Plan's Show menu on phones (Goldy's pick Plan-C). */
export function WalkSections({ sections, className }: { sections: WalkSection[]; className?: string }) {
  // While a section's extra controls are open, the rest can fold away, leaving just them.
  const [only, setOnly] = useState(false);
  const open = sections.find((s) => s.extra);
  if (only && !open) setOnly(false);
  const focused = only && !!open;
  // Goldy's pick Exp-P (Dec 18): each layer is one row with a small + to add one; the Draw section goes away.
  const merged = mergeAdds(sections);
  // While drawing, the Draw section holds only Done: keep the layer rows (their + dimmed) so the card keeps its shape.
  const rowKeys = useRef<Set<string>>(new Set());
  if (merged.drawAt >= 0) rowKeys.current = new Set([...merged.adds.keys()].map((i) => i.key));
  const drawing = merged.drawAt < 0 && rowKeys.current.size > 0 && sections.some((s) => s.items.some((i) => i.key === 'done'));
  const kept = new Set<WalkItem>();
  if (drawing) {
    const seen = new Set<string>();
    for (const it of sections.flatMap((x) => x.items)) if (rowKeys.current.has(it.key) && !seen.has(it.key)) (seen.add(it.key), kept.add(it));
  }
  const isRow = (it: WalkItem) => merged.adds.has(it) || kept.has(it);
  return (
      <nav className={'walk-col' + (className ? ' ' + className : '')} aria-label="Field walk options">
        {focused && open ? (
          <div className="wc-sec">
            <button className="wc-only" onClick={() => setOnly(false)}>‹ All options</button>
            {open.extra}
          </div>
        ) : sections
          .map((s, n) => (n === merged.drawAt ? { ...s, items: merged.leftover } : s))
          .filter((s) => s.items.length > 0)
          .map((s) => {
            // Goldy's pick Exp-E (Dec 18): the tile that opened the extra grows into a box holding it, so it's
            // plain which controls belong to which tile, and the card keeps its width.
            const owner = s.extra ? growOwner(s) : undefined;
            const rows = s.items.filter(isRow);
            const rest = s.items.filter((it) => !isRow(it));
            return (
              <div key={s.title} className="wc-sec">
                <div className="wc-head">{s.title}</div>
                {rows.length > 0 && (
                  <div className="wc-rows">
                    {rows.map((it) => {
                      const add = merged.adds.get(it);
                      return (
                        <div key={it.key} className="wc-row" style={it.color ? ({ '--c': it.color } as CSSProperties) : undefined}>
                          <WalkTile it={it} />
                          <button className="wc-add" onClick={add?.onClick} disabled={!add || add.disabled} aria-label={'Add ' + (add?.label ?? it.label).replace(/^\+\s*/, '')}>
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12" /></svg>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
                {rest.length > 0 && (
                  <div className="wc-grid">
                    {rest.map((it) =>
                      it === owner ? (
                        <div key={it.key} className="wc-grow" role="group" aria-label={it.label} style={it.color ? ({ '--grow': it.color } as CSSProperties) : undefined}>
                          <div className="wc-grow-head">
                            <span className="wc-icon">{it.icon}</span>
                            <b>{it.label}</b>
                            <button className="wc-grow-x" onClick={it.onClick} aria-label={'Close ' + it.label}><Ic n="cross" /></button>
                          </div>
                          {s.extra}
                          <button className="wc-only" onClick={() => setOnly(true)}>Only {s.extraName ?? 'this'} ›</button>
                        </div>
                      ) : (
                        <WalkTile key={it.key} it={it} />
                      ),
                    )}
                  </div>
                )}
                {s.extra && !owner && (
                  <>
                    <button className="wc-only" onClick={() => setOnly(true)}>Only {s.extraName ?? 'this'} ›</button>
                    {s.extra}
                  </>
                )}
              </div>
            );
          })}
      </nav>
  );
}

function WalkTile({ it }: { it: WalkItem }) {
  return (
    <button className={'wc-tile' + (it.on ? ' on' : '')} onClick={it.onClick} disabled={it.disabled} aria-pressed={it.on === undefined ? undefined : it.on}>
      <span className="wc-icon">{it.icon}</span>
      <span className="wc-label">{it.label}</span>
    </button>
  );
}

/** The lane options, shown while lanes are: simple line or 3D cone, and the break/bounce heat map (Goldy's list build A1). */
export function laneItems(settings: Settings, onSettings: (p: Partial<Settings>) => void, lanesShown: boolean): WalkItem[] {
  if (!lanesShown) return [];
  const l = settings.lanes ?? {};
  return [
    { key: 'cones', label: 'Cones', icon: WALK_ICON.cone, color: '#ff3b30', on: !!l.cones, onClick: () => onSettings({ lanes: { ...l, cones: !l.cones } }) },
    { key: 'heat', label: 'Break range', icon: WALK_ICON.heat, color: '#1f9e89', on: !!l.heat, onClick: () => onSettings({ lanes: { ...l, heat: !l.heat } }) },
    // Paint bounces under 100, 130, or 160 fps (Goldy): each tap steps to the next.
    { key: 'bounce', label: `Bounces <${l.bounce ?? BOUNCE_FPS}`, icon: WALK_ICON.bounceAt, color: '#e0592a', on: (l.bounce ?? BOUNCE_FPS) !== BOUNCE_FPS, onClick: () => onSettings({ lanes: { ...l, bounce: nextBounce(l.bounce ?? BOUNCE_FPS) } }) },
  ];
}

/** One switch per person who drew lines here (Goldy, Dec 20): hide others' lines to focus on your own role. */
export function peopleItems(marks: Mark[], settings: Settings, onSettings: (p: Partial<Settings>) => void): WalkItem[] {
  const hide = settings.hideBy ?? [];
  return authorsOf(marks).map((name) => {
    const on = !hide.includes(name);
    return { key: 'by-' + name, label: name + "'s lines", icon: WALK_ICON.dot('#8a8f98'), on, onClick: () => onSettings({ hideBy: on ? [...hide, name] : hide.filter((h) => h !== name) }) };
  });
}

/** Which end's names show (Goldy's Name-B2): each tap steps All, Side 1, Side 2. */
export function nameSideItem(settings: Settings, onSettings: (p: Partial<Settings>) => void): WalkItem {
  const s = settings.nameSide;
  return { key: 'name-side', label: s === 1 || s === 2 ? sideLabel(s) : 'All sides', icon: WALK_ICON.names, on: s === 1 || s === 2, onClick: () => onSettings({ nameSide: nextSide(s) }) };
}

/** Flip: each end's name reads upright from that end (2D). */
export function nameFlipItem(settings: Settings, onSettings: (p: Partial<Settings>) => void): WalkItem {
  return { key: 'name-flip', label: 'Flip names', icon: WALK_ICON.names, on: !!settings.nameFlip, onClick: () => onSettings({ nameFlip: !settings.nameFlip }) };
}

/** The view as a picture, into the tray. */
export function slideItem(take: () => void): WalkItem {
  return { key: 'slide', label: SOLO ? 'Take a picture' : 'Make slide', icon: WALK_ICON.picture, onClick: take };
}

/** The Shot tile: opens the shooter height and paint (ShotPanel). Lit while open or set off the standard. */
export function shotItem(settings: Settings, open: boolean, toggle: () => void): WalkItem {
  const set = settings.shot?.height !== undefined || (settings.shot?.paint ?? STD_PAINT) !== STD_PAINT;
  return { key: 'shot', label: 'Shot Dynamics', icon: WALK_ICON.shot, color: '#39c46a', on: open || set, onClick: toggle };
}

/** The Logos tile: opens the list of logos for the bunkers, in place of the menu. Lit while the field wears any. */
export function logosItem(on: boolean, open: () => void): WalkItem {
  return { key: 'logos', label: 'Logos', icon: LINE_ICON.picture, on, onClick: open };
}

/** The Shot sim tile (Goldy's S-H, Dec 22): opens the simulator's card. Lit while it's open or a shot is on the field. */
export function simItem(open: boolean, onField: boolean, toggle: () => void): WalkItem {
  return { key: 'sim', label: 'Shot sim', icon: WALK_ICON.sim, on: open || onField, onClick: toggle };
}
