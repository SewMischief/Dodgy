/**
 * Pinch-zoom on the whole page, on the iPad as well as phones (Plan B step 9).
 * Fields, 3D walks, sliders, and other spots that read two fingers themselves say so with
 * `touch-action: none`; a pinch that starts there stays theirs. Anywhere else, Safari zooms the page.
 */

/** The bits of an element this check reads, so it can be tested without a browser. */
export interface ZoomNode {
  parentElement: ZoomNode | null;
}

/** True when a two-finger gesture starting on `el` belongs to the app, not to page zoom. */
export function ownsPinch<T extends ZoomNode>(el: T | null, touchAction: (el: T) => string): boolean {
  for (let n: T | null = el; n; n = n.parentElement as T | null) {
    if (touchAction(n) === 'none') return true;
  }
  return false;
}

/** Hooks it up: Safari's gesture events fire before it zooms, so blocking one keeps the pinch in the app. */
export function startPageZoom(): void {
  const style = (el: Element) => getComputedStyle(el).touchAction;
  document.addEventListener('gesturestart', (e) => {
    if (ownsPinch(e.target instanceof Element ? e.target : null, style)) e.preventDefault();
  });
  // Double tap never zooms: buttons and the field use quick taps.
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
}
