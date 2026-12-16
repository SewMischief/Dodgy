import { useEffect, useRef, useState } from 'react';
import './deck.css';

/**
 * Library › Physics deck: every slide of the paintball physics deck, with its words and talking notes.
 * Files come from public/deck/ (scripts/build-deck.py makes them from docs/physics-deck/). Nothing here is in the
 * offline precache: the slide list loads when this page opens, and each picture only when it scrolls into view.
 */

// clip: this slide is a film in the deck; deck/anim/<id>.mp4 plays it here (loaded only when tapped).
interface Slide { n: number; id: string; title: string; text: string; notes: string; clip?: boolean }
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
  return (
    <div className="lib-panel deck-page">
      <p className="muted deck-sub">How a paintball flies, and what changes it. {deck.slides.length} slides, package {deck.version}. Tap a slide to open it.</p>
      <ol className="deck-grid">
        {deck.slides.map((s, i) => (
          <li key={s.n}>
            <button className="deck-thumb" onClick={() => setOpen(i)}>
              <img src={pic(s.n, 'thumbs')} alt="" width={400} height={225} loading="lazy" decoding="async" />
              <span><b>{s.n}</b> {s.title}</span>
            </button>
          </li>
        ))}
      </ol>
      {open !== null && <Viewer deck={deck} at={open} onAt={setOpen} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Viewer({ deck, at, onAt, onClose }: { deck: Deck; at: number; onAt: (i: number) => void; onClose: () => void }) {
  const [show, setShow] = useState<'words' | 'notes'>('notes');
  const s = deck.slides[at];
  const last = deck.slides.length - 1;
  const go = (d: number) => onAt(Math.min(last, Math.max(0, at + d)));
  const startX = useRef<number | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    // Warm the next picture so swiping forward is instant.
    if (at < last) new Image().src = pic(deck.slides[at + 1].n, 'slides');
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <div className="deck-viewer" role="dialog" aria-label={`Slide ${s.n}`}>
      <div className="deck-bar">
        <button className="btn" onClick={onClose}>‹ All slides</button>
        <span className="deck-count">{s.n} / {deck.slides.length}</span>
        <span className="deck-nav">
          <button className="btn" onClick={() => go(-1)} disabled={at === 0} aria-label="Previous slide">‹</button>
          <button className="btn" onClick={() => go(1)} disabled={at === last} aria-label="Next slide">›</button>
        </span>
      </div>
      <div
        className="deck-stage"
        onPointerDown={(e) => (startX.current = e.clientX)}
        onPointerUp={(e) => {
          if (startX.current === null) return;
          const dx = e.clientX - startX.current;
          startX.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        <img key={s.n} src={pic(s.n, 'slides')} alt={s.title} width={1280} height={720} decoding="async" draggable={false} />
      </div>
      {s.clip && (
        <div className="deck-film">
          <video key={s.id} src={`${BASE}anim/${s.id}.mp4?v=${ver}`} poster={`${BASE}anim/${s.id}.webp?v=${ver}`} controls loop muted playsInline preload="none" aria-label={`${s.title}, film`} />
        </div>
      )}
      <div className="deck-words">
        <div className="seg" role="tablist">
          <button className={show === 'notes' ? 'on' : ''} onClick={() => setShow('notes')}>Talking notes</button>
          <button className={show === 'words' ? 'on' : ''} onClick={() => setShow('words')}>Words on the slide</button>
        </div>
        <h3>{s.title}</h3>
        {(show === 'notes' ? s.notes : s.text.replace(/ \| /g, '\n')).split('\n').filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}
      </div>
    </div>
  );
}
