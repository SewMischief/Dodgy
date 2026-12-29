// The physics deck's files (public/deck/), named in one place for the page that shows them and for saving them all offline.

// clip: this slide has a film, deck/anim/<id>.mp4; box: where it sits on the slide ([x, y, w, h] fractions), so the
// slideshow plays it in place over the slide picture. safe: a safe ground slide's words and
// notes when it's flipped to dark = safe; it has a second picture for that too.
export interface Slide { n: number; id: string; title: string; text: string; notes: string; clip?: boolean; box?: number[]; safe?: { text: string; notes: string } }
export interface Deck { version: string; slides: Slide[] }

// ?v= keeps the offline copy in step with the package: a new version fetches fresh files.
export const deckPic = (d: Deck, n: number, kind: 'slides' | 'thumbs', safe = false) => `deck/${kind}/${String(n).padStart(2, '0')}${safe ? '-safe' : ''}.webp?v=${d.version}`;
export const deckFilm = (d: Deck, id: string) => `deck/anim/${id}.mp4?v=${d.version}`;

/** Every picture and film in the deck. */
export const deckFiles = (d: Deck) => d.slides.flatMap((s) => [deckPic(d, s.n, 'slides'), deckPic(d, s.n, 'thumbs'), ...(s.safe ? [deckPic(d, s.n, 'slides', true)] : []), ...(s.clip ? [deckFilm(d, s.id)] : [])]);
