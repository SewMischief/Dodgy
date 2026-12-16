import { LAYERS, formatDates } from '../lib/marks.ts';
import type { Layout, MarkLayer } from '../lib/types.ts';
import type { SlideKey } from './draw.ts';
import { KEY_LABEL } from './layout.ts';

/** A slide's title (the event, or the layout) and its small line (layout name if different, dates, place). */
export function slideHeading(layout: Pick<Layout, 'name' | 'event'>): { title: string; sub: string } {
  const ev = layout.event ?? {};
  const title = ev.name || layout.name;
  const sub = [ev.name && layout.name !== ev.name ? layout.name : '', formatDates(ev.start, ev.end), ev.place].filter(Boolean).join(' · ');
  return { title, sub };
}

/** The layers key: only layers that are showing and have something drawn. */
export function slideKeys(layout: Pick<Layout, 'marks'>, isShown: (id: MarkLayer) => boolean): SlideKey[] {
  return LAYERS.filter((l) => isShown(l.id) && (layout.marks ?? []).some((m) => m.layer === l.id)).map((l) => ({ color: l.color, label: KEY_LABEL[l.id] }));
}
