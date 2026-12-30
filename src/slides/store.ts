import { useSyncExternalStore } from 'react';
import { wouldLose } from '../lib/wouldLose';
import { MAX_SLIDES, slideNames } from './layout';

/** A slide waiting in the tray. Kept in memory only: they go to the share sheet, not into the app's saved data. */
export interface Slide {
  id: number;
  blob: Blob;
  /** Object URL of the blob, for the tray's small picture. */
  url: string;
}

let slides: Slide[] = [];
let base = 'field';
let nextId = 1;
const listeners = new Set<() => void>();
const changed = () => {
  wouldLose('slides', slides.length > 0);
  listeners.forEach((l) => l());
};

export function addSlide(blob: Blob, name: string): number {
  if (slides.length >= MAX_SLIDES) return -1;
  base = name;
  slides = [...slides, { id: nextId++, blob, url: URL.createObjectURL(blob) }];
  changed();
  return slides.length;
}

export function removeSlide(id: number) {
  const s = slides.find((x) => x.id === id);
  if (s) URL.revokeObjectURL(s.url);
  slides = slides.filter((x) => x.id !== id);
  changed();
}

export function clearSlides() {
  slides.forEach((s) => URL.revokeObjectURL(s.url));
  slides = [];
  changed();
}

export function slideFiles(): File[] {
  const names = slideNames(base, slides.length);
  return slides.map((s, i) => new File([s.blob], names[i], { type: 'image/jpeg' }));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useSlides = () => useSyncExternalStore(subscribe, () => slides);
