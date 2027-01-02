// Field slides for meeting decks (list item C2, Dec 15). The sizes and where each part goes on a slide:
// kept apart from the drawing so they can be tested without a browser.
import { SLIDE } from '../lib/solo.ts';

/** A 16:9 slide, the size Keynote, PowerPoint, and Google Slides use. */
export const SLIDE_W = 1920;
export const SLIDE_H = 1080;
/** The dark title bar across the top. */
export const HEAD = 110;
/** Gap from the slide's edges to the minimap and the key. */
export const EDGE = 40;
/** The minimap inset's width on the slide. */
export const MINI_W = 430;
/** At most this many slides wait in the tray (each is a full picture held in memory). */
export const MAX_SLIDES = 12;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The part of a picture (sw × sh) that fills a box (dw × dh) with nothing stretched: the 3D view is cut at the
 * sides or the top and bottom. Top and bottom cuts take more off the top (sky) than the bottom (field): `keepLow`
 * is the share of the cut taken off the top.
 */
export function coverCrop(sw: number, sh: number, dw: number, dh: number, keepLow = 0.6): Rect {
  const scale = Math.max(dw / sw, dh / sh);
  const w = dw / scale;
  const h = dh / scale;
  return { x: (sw - w) / 2, y: (sh - h) * keepLow, w, h };
}

/** Where a whole picture (sw × sh) sits inside a box, nothing cut off (the 2D layout keeps every bunker). */
export function containRect(sw: number, sh: number, box: Rect): Rect {
  const scale = Math.min(box.w / sw, box.h / sh);
  const w = sw * scale;
  const h = sh * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** The picture area below the title bar. */
export const BODY: Rect = { x: 0, y: HEAD, w: SLIDE_W, h: SLIDE_H - HEAD };

/** On a slide of the whole field, the key and the QR card have this column on the right, and the field the rest, so nothing sits on a bunker. */
export const SIDE: Rect = { x: SLIDE_W - EDGE - 640, y: HEAD + EDGE / 2, w: 640, h: SLIDE_H - HEAD - EDGE };
export const WHOLE: Rect = { x: EDGE, y: SIDE.y, w: SIDE.x - EDGE * 2, h: SIDE.h };

/** Words over as many lines as they need to stay inside a width. `measure` says how wide some words are. */
export function wrapWords(text: string, width: number, measure: (words: string) => number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : '';
    if (longer && measure(longer) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** The minimap inset, bottom right, keeping the minimap's own shape. */
export function miniRect(mw: number, mh: number): Rect {
  const h = (mh / mw) * MINI_W;
  return { x: SLIDE_W - EDGE - MINI_W, y: SLIDE_H - EDGE - h, w: MINI_W, h };
}

/** File names for a set of slides: "World-Cup-2026-slide-1.jpg" and so on ("picture" in Field Day). */
export function slideNames(base: string, count: number): string[] {
  const clean = (base || 'field').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'field';
  return Array.from({ length: count }, (_, i) => `${clean}-${SLIDE.toLowerCase()}-${i + 1}.jpg`);
}

/** Words for the layers key on a slide. */
export const KEY_LABEL: Record<string, string> = { bounce: 'Bounce shots', lane: 'Lanes', breakout: 'Breakouts' };
