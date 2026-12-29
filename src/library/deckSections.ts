/**
 * Library › Physics deck: the parts of the deck, so the single slides can be kept in folded groups.
 * Each part starts at a slide id (ids stay put when the deck thread renumbers slides). A slide belongs to the
 * part whose start comes last before it; slides before the first start go into the first part.
 */
export const DECK_PARTS: { start: string; name: string }[] = [
  { start: 'dodgy-cover', name: 'Opening' },
  { start: 'launch', name: 'The launch' },
  { start: 'flight-time', name: 'Flight time and arcs' },
  { start: 'speed', name: 'Speed and how hard it hits' },
  { start: 'dead-zone', name: 'Off the break: dead zones and safe ground' },
  { start: 'atmo-temp', name: 'Air, weather, and wind' },
  { start: 'tip-miss', name: 'Small aim errors' },
  { start: 'lead-runner', name: 'Runners and streams of paint' },
  { start: 'cause-effect', name: 'What moves your shot' },
  { start: 'paint-size', name: 'How much paint matters' },
  { start: 'dodgy-end', name: 'Closing' },
];

export interface Part<T> { name: string; first: number; slides: T[] }

/** Splits the slides (in deck order) into parts. `first` is the index of the part's first slide in the deck. */
export function groupSlides<T extends { id: string }>(slides: T[]): Part<T>[] {
  const starts = new Map(DECK_PARTS.map((p) => [p.start, p.name]));
  const parts: Part<T>[] = [];
  slides.forEach((s, i) => {
    const name = starts.get(s.id);
    if (name || parts.length === 0) parts.push({ name: name ?? DECK_PARTS[0].name, first: i, slides: [] });
    parts[parts.length - 1].slides.push(s);
  });
  return parts;
}
