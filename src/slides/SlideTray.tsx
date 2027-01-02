import { useState } from 'react';
import FloatCard from '../components/FloatCard';
import { shareFiles } from '../lib/share';
import { clearSlides, removeSlide, slideFiles, useSlides } from './store';
import { Ic } from '../lib/lineIcons';
import { SLIDE } from '../lib/solo';

/** An iPhone has no room for the open tray beside everything else, so there it starts as its chip. */
const small = () => document.documentElement.classList.contains('phone') && !document.documentElement.classList.contains('tablet');

/**
 * Slides waiting to go into a meeting deck (list item C2). "Slide" in the field's menu adds the view here;
 * Share sends them all at once to the share sheet (Save to Photos or Files, Keynote, AirDrop). Shows only
 * while there are slides. A card you can drag, and fold to a chip.
 */
export default function SlideTray({ left = false }: { /** Starts on the left, across from the Bunkers card. */ left?: boolean }) {
  const slides = useSlides();
  const [note, setNote] = useState('');
  if (!slides.length) return null;
  const n = slides.length;
  const what = SLIDE.toLowerCase();
  const share = async () => {
    const r = await shareFiles(slideFiles(), `Field ${what}${n === 1 ? '' : 's'}`);
    if (r !== 'cancelled') {
      setNote(r === 'shared' ? 'Shared' : 'Saved');
      setTimeout(() => setNote(''), 1600);
    }
  };
  return (
    <FloatCard
      id={left ? 'slides-left' : 'slides'}
      title={`${SLIDE}s (${n})`}
      chip={<span className="st-chip">{SLIDE}s <b>{n}</b></span>}
      start={{ open: !small(), fx: left ? 0 : 1, fy: 0 }}
      className="fc-slides"
      zoneClass="z-slides"
    >
      <div className="st-body">
        <div className="st-row">
          {slides.map((s, i) => (
            <div key={s.id} className="st-thumb">
              <img src={s.url} alt={`${SLIDE} ${i + 1}`} />
              <button className="st-x" aria-label={`Remove ${what} ${i + 1}`} onClick={() => removeSlide(s.id)}><Ic n="cross" /></button>
            </div>
          ))}
        </div>
        <div className="st-actions">
          <button className="btn" onClick={clearSlides}>Clear</button>
          <button className="btn primary" onClick={() => void share()}>{note || `Share ${n} ${what}${n === 1 ? '' : 's'}`}</button>
        </div>
      </div>
    </FloatCard>
  );
}
