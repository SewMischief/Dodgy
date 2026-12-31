import { useEffect, useRef, useState } from 'react';
import { groupSlides } from './deckSections';
import { deckFilm, deckPic, type Deck, type Slide } from './deckFiles';
import './deck.css';
import { DodgyButton, MenuDrop } from '../components/DodgyMenu';
import { Ic, LINE_ICON } from '../lib/lineIcons';

/**
 * Library › Physics deck: plays the paintball physics deck as a full-screen slideshow, and keeps every single slide
 * in folded groups by part of the deck. Files come from public/deck/ (scripts/build-deck.py makes them from
 * docs/physics-deck/). None of it is in the app's offline copy (Your profile › Save everything for offline
 * gets it all): the slide list loads when this page opens, thumbnails
 * only when their group is unfolded, and the slideshow loads the slide on screen plus the next one.
 */

const BASE = import.meta.env.BASE_URL;

export default function DeckPage() {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    fetch(`${BASE}deck/deck.json`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then(setDeck, () => setErr(true));
  }, []);

  if (err) return <div className="lib-panel"><p className="muted">The deck didn't load. It needs the internet the first time.</p></div>;
  if (!deck) return <div className="lib-panel"><p className="muted">Loading the deck…</p></div>;
  const films = deck.slides.filter((s) => s.clip).length;
  const cover = deck.slides.find((s) => s.id === 'cover') ?? deck.slides[0];
  return (
    <div className="lib-panel deck-page">
      <button className="deck-hero" onClick={() => setOpen(0)}>
        <img src={BASE + deckPic(deck, cover.n, 'thumbs')} alt="" width={400} height={225} decoding="async" />
        <span className="deck-hero-text">
          <b>The physics of a paintball</b>
          <span className="muted">{deck.slides.length} slides, {films} films, package {deck.version}</span>
          <span className="btn primary deck-play"><Ic n="play" /> Play slideshow</span>
        </span>
      </button>
      <h3 className="deck-h">Single slides</h3>
      {groupSlides(deck.slides).map((part) => (
        <details key={part.first} className="deck-part">
          <summary>
            <span>{part.name}</span>
            <span className="muted">{part.slides.length === 1 ? `slide ${part.slides[0].n}` : `slides ${part.slides[0].n}–${part.slides[part.slides.length - 1].n}`}</span>
          </summary>
          <ol className="deck-grid">
            {part.slides.map((s, j) => (
              <li key={s.n}>
                <button className="deck-thumb" onClick={() => setOpen(part.first + j)}>
                  <img src={BASE + deckPic(deck, s.n, 'thumbs')} alt="" width={400} height={225} loading="lazy" decoding="async" />
                  <span><b>{s.n}</b> {s.clip && <><Ic n="film" /> </>}{s.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </details>
      ))}
      {open !== null && <Slideshow deck={deck} at={open} onAt={setOpen} onClose={() => setOpen(null)} />}
    </div>
  );
}

type Fs = HTMLElement & { webkitRequestFullscreen?: () => void };
type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };

/**
 * Full-screen slideshow: the slide fills the screen, with only the logo's menu (back to the deck, Notes, and the parts)
 * and back and next on top. On the flat safe ground slide the menu also flips dark = danger to dark = safe. Swiping also moves. Installed to the Home Screen, the iPhone shows it edge to edge.
 */
function Slideshow({ deck, at, onAt, onClose }: { deck: Deck; at: number; onAt: (i: number) => void; onClose: () => void }) {
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<'notes' | 'words' | null>(null);
  const [safe, setSafe] = useState(false); // the flat safe ground slide: dark = safe instead of dark = danger
  const root = useRef<HTMLDivElement>(null);
  const down = useRef<{ x: number; y: number } | null>(null);
  const s = deck.slides[at];
  const last = deck.slides.length - 1;
  const pic = (x: Slide) => BASE + deckPic(deck, x.n, 'slides', safe && !!x.safe);
  const words = (safe && s.safe) || s;
  const go = (d: number) => onAt(Math.min(last, Math.max(0, at + d)));

  // Real full screen where the browser allows it (iPad, computers). A plain Safari tab on iPhone can't, so it keeps
  // Safari's bars; the Home Screen app has none.
  useEffect(() => {
    const el = root.current as Fs | null;
    try {
      const p = el?.requestFullscreen ? el.requestFullscreen() : el?.webkitRequestFullscreen?.();
      if (p instanceof Promise) p.catch(() => {});
    } catch { /* not allowed here */ }
    const d = document as FsDoc;
    return () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (d.webkitFullscreenElement) d.webkitExitFullscreen?.();
    };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(-1);
      else if (e.key === 'Home') onAt(0);
      else if (e.key === 'End') onAt(last);
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  // Warm the next picture so moving forward is instant.
  const ahead = at < last ? pic(deck.slides[at + 1]) : null;
  useEffect(() => { if (ahead) new Image().src = ahead; }, [ahead]);

  return (
    <div ref={root} className="ss" role="dialog" aria-label={`Slideshow, slide ${s.n} of ${deck.slides.length}`}>
      <div
        className="ss-stage"
        onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const st = down.current;
          down.current = null;
          if (!st) return;
          const dx = e.clientX - st.x;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - st.y)) go(dx < 0 ? 1 : -1);
          else if (Math.abs(dx) < 12) setMenu(false);
        }}
      >
        <div className="ss-slide">
          <img key={s.n} src={pic(s)} alt={s.title} width={1280} height={720} decoding="async" draggable={false} />
          {s.clip && s.box && (
            <video
              key={s.id}
              src={BASE + deckFilm(deck, s.id)}
              style={{ left: `${s.box[0] * 100}%`, top: `${s.box[1] * 100}%`, width: `${s.box[2] * 100}%`, height: `${s.box[3] * 100}%` }}
              autoPlay loop muted playsInline preload="auto" aria-label={`${s.title}, film`}
            />
          )}
        </div>
      </div>
      <button className="ss-btn ss-back" onClick={() => go(-1)} disabled={at === 0} aria-label="Previous slide">{LINE_ICON.left}</button>
      <button className="ss-btn ss-next" onClick={() => go(1)} disabled={at === last} aria-label="Next slide">{LINE_ICON.right}</button>
      {!menu && <DodgyButton open={false} onClick={() => setMenu(true)} label="Slideshow menu" />}
      {menu && (
        <MenuDrop title={`Slide ${s.n} of ${deck.slides.length}`} up={{ to: 'Physics deck', go: onClose }} onClose={() => setMenu(false)}>
          <button className="fm-li" onClick={() => { setSheet(sheet ? null : 'notes'); setMenu(false); }}>
            <span className="fm-tile-ic">{LINE_ICON.note}</span>
            <span>{sheet ? 'Hide notes' : 'Notes'}</span>
          </button>
          {s.safe && (
            <div className="fm-sec">
              <h3>Fog</h3>
              {[false, true].map((v) => (
                <button key={String(v)} className={'fm-li' + (safe === v ? ' on' : '')} aria-pressed={safe === v} onClick={() => { setSafe(v); setMenu(false); }}><span>{v ? 'Dark = safe' : 'Dark = danger'}</span></button>
              ))}
            </div>
          )}
          <div className="fm-sec">
            <h3>Go to</h3>
            {groupSlides(deck.slides).map((p) => {
              const on = at >= p.first && at < p.first + p.slides.length;
              return <button key={p.first} className={'fm-li' + (on ? ' on' : '')} aria-pressed={on} onClick={() => { onAt(p.first); setMenu(false); }}><span>{p.name}</span></button>;
            })}
          </div>
        </MenuDrop>
      )}
      {sheet && (
        <div className="ss-sheet">
          <div className="sheet-head">
            <h2>{s.title}</h2>
            <button className="btn ghost" onClick={() => setSheet(null)} aria-label="Hide notes"><Ic n="cross" /></button>
          </div>
          <div className="seg" role="tablist">
            <button className={sheet === 'notes' ? 'on' : ''} onClick={() => setSheet('notes')}>Talking notes</button>
            <button className={sheet === 'words' ? 'on' : ''} onClick={() => setSheet('words')}>Words on the slide</button>
          </div>
          {(sheet === 'notes' ? words.notes : words.text.replace(/ \| /g, '\n')).split('\n').filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}
        </div>
      )}
    </div>
  );
}
