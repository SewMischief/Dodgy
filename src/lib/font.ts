/**
 * The app's font (Goldy, Dec 18): Lexend everywhere, with Public Sans as the one other pick (menu › Theme › Font).
 * Both are bundled in src/fonts.css. The pick is per device. Canvas text (field labels, 3D signs, slides) reads
 * uiFont(), so it matches the page.
 */
export type FontId = 'lexend' | 'publicsans';

export const FONTS: { id: FontId; name: string; family: string }[] = [
  { id: 'lexend', name: 'Lexend', family: 'Lexend' },
  { id: 'publicsans', name: 'Public Sans', family: 'Public Sans' },
];

const KEY = 'dodgy:font';
const FALLBACK = '-apple-system, system-ui, sans-serif';

function stored(): FontId {
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    return FONTS.some((f) => f.id === v) ? (v as FontId) : 'lexend';
  } catch {
    return 'lexend';
  }
}

// Read on first use, not at load: Field Day moves its storage aside first (src/field/storage.ts).
let current: FontId | null = null;

export const fontId = (): FontId => (current ??= stored());

/** The CSS font-family list for canvas text, matching the page. */
export const uiFont = (id: FontId = fontId()) => `'${FONTS.find((f) => f.id === id)!.family}', ${FALLBACK}`;

/** Puts the pick on the page (fonts.css reads html[data-font]) and keeps it on this device. */
export function setFont(id: FontId) {
  current = id;
  try {
    globalThis.localStorage?.setItem(KEY, id);
  } catch {
    /* private mode: the pick lasts until the app closes */
  }
  if (typeof document !== 'undefined') document.documentElement.dataset.font = id;
}

/** Resolves once the picked font is ready, so canvas text drawn after it uses the font, not the fallback. */
export function fontReady(): Promise<unknown> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  return document.fonts.load(`600 16px ${uiFont()}`).catch(() => undefined);
}
