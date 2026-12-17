import { useEffect, useRef, useState } from 'react';
import { groupSlides } from './deckSections';
import './deck.css';

/**
 * Library › Physics deck: plays the paintball physics deck as a full-screen slideshow, and keeps every single slide
 * in folded groups by part of the deck. Files come from public/deck/ (scripts/build-deck.py makes them from
 * docs/physics-deck/). Nothing here is in the offline precache: the slide list loads when this page opens, thumbnails
 * only when their group is unfolded, and the slideshow loads the slide on screen plus the next one.
 */

// clip: this slide has a film, deck/anim/<id>.mp4; box: where it sits on the slide ([x, y, w, h] fractions), so the
// slideshow plays it in place over the slide picture.
interface Slide { n: number; id: string; title: string; text: string; notes: string; clip?: boolean; box?: number[] }
interface Deck { version: string; slides: Slide[] }

const BASE = `${import.meta.env.BASE_URL}deck/`;
// ?v= keeps the offline copy in step with the package: a new version fetches fresh pictures.
let ver = '';
const pic = (n: number, kind: 'slides' | 'thumbs') => `${BASE}${kind}/${String(n).padStart(2, '0')}.webp?v=${ver}`;

export default function DeckPage() {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    fetch(`${BASE}deck.json`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((d: Deck) => {
      ver = d.version;
      setDeck(d);
    }, () => setErr(true));
  }, []);

  if (err) return <div className="lib-panel"><p className="muted">The deck didn't load. It needs the internet the first time.</p></div>;
  if (!deck) return <div className="lib-panel"><p className="muted">Loading the deck…</p></div>;
  const films = deck.slides.filter((s) => s.clip).length;
  const cover = deck.slides.find((s) => s.id === 'cover') ?? deck.slides[0];
  return (
    <div className="lib-panel deck-page">
      <button className="deck-hero" onClick={() => setOpen(0)}>
        <img src={pic(cover.n, 'thumbs')} alt="" width={400} height={225} decoding="async" />
        <span className="deck-hero-text">
          <b>The physics of a paintball</b>
          <span className="muted">{deck.slides.length} slides, {films} films, package {deck.version}</span>
          <span className="btn primary deck-play">▶ Play slideshow</span>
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
                  <img src={pic(s.n, 'thumbs')} alt="" width={400} height={225} loading="lazy" decoding="async" />
                  <span><b>{s.n}</b> {s.clip && '🎬 '}{s.title}</span>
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
 * Full-screen slideshow: the slide fills the screen, with only ‹ › and one folded menu (count, Notes, go to a part,
 * Close) on top. Swiping also moves. Installed to the Home Screen, the iPhone shows it edge to edge.
 */
function Slideshow({ deck, at, onAt, onClose }: { deck: Deck; at: number; onAt: (i: number) => void; onClose: () => void }) {
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<'notes' | 'words' | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const down = useRef<{ x: number; y: number } | null>(null);
  const s = deck.slides[at];
  const last = deck.slides.length - 1;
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
  useEffect(() => { if (at < last) new Image().src = pic(deck.slides[at + 1].n, 'slides'); }, [at, last, deck]);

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
          <img key={s.n} src={pic(s.n, 'slides')} alt={s.title} width={1280} height={720} decoding="async" draggable={false} />
          {s.clip && s.box && (
            <video
              key={s.id}
              src={`${BASE}anim/${s.id}.mp4?v=${ver}`}
              style={{ left: `${s.box[0] * 100}%`, top: `${s.box[1] * 100}%`, width: `${s.box[2] * 100}%`, height: `${s.box[3] * 100}%` }}
              autoPlay loop muted playsInline preload="auto" aria-label={`${s.title}, film`}
            />
          )}
        </div>
      </div>
      <button className="ss-btn ss-back" onClick={() => go(-1)} disabled={at === 0} aria-label="Previous slide">‹</button>
      <button className="ss-btn ss-next" onClick={() => go(1)} disabled={at === last} aria-label="Next slide">›</button>
      <div className={`ss-menu${menu ? ' open' : ''}`}>
        <button className="ss-btn" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Menu">{menu ? '✕' : '☰'}</button>
        {menu && (
          <div className="ss-menu-card">
            <div className="ss-count">Slide {s.n} of {deck.slides.length}</div>
            <button className="btn" onClick={onClose}>Close slideshow</button>
            <button className="btn" onClick={() => { setSheet(sheet ? null : 'notes'); setMenu(false); }}>{sheet ? 'Hide notes' : 'Notes'}</button>
            <div className="ss-parts">
              {groupSlides(deck.slides).map((p) => (
                <button key={p.first} className={at >= p.first && at < p.first + p.slides.length ? 'on' : ''} onClick={() => { onAt(p.first); setMenu(false); }}>{p.name}</button>
              ))}
            </div>
          </div>
        )}
      </div>
      {sheet && (
        <div className="ss-sheet">
          <div className="seg" role="tablist">
            <button className={sheet === 'notes' ? 'on' : ''} onClick={() => setSheet('notes')}>Talking notes</button>
            <button className={sheet === 'words' ? 'on' : ''} onClick={() => setSheet('words')}>Words on the slide</button>
            <button onClick={() => setSheet(null)} aria-label="Hide notes">✕</button>
          </div>
          <h3>{s.title}</h3>
          {(sheet === 'notes' ? s.notes : s.text.replace(/ \| /g, '\n')).split('\n').filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}
        </div>
      )}
    </div>
  );
}
