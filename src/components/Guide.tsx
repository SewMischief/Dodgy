import { lazy, Suspense, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { GuidePage } from '../lib/guide';
import { loadNotes } from './guideNotes';
import { applyLabels } from '../lib/labels';

// Control labels start hidden unless turned on in the guide.
applyLabels();

// The guide itself (all its text) loads only when ? is tapped, so every page opens quicker.
const GuideSheet = lazy(() => import('./GuideSheet'));


// ---- Which page is showing -------------------------------------------------------------
// Every page's header says which guide it uses. The newest one on screen wins (so the 3D view,
// which opens on top of the 2D field, shows its own guide), and closing it falls back.

let stack: { id: number; page: GuidePage }[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export function useGuidePage(page: GuidePage) {
  const [id] = useState(() => nextId++);
  useLayoutEffect(() => {
    stack = [...stack.filter((s) => s.id !== id), { id, page }];
    emit();
    return () => {
      stack = stack.filter((s) => s.id !== id);
      emit();
    };
  }, [id, page]);
}

function currentPage(): GuidePage {
  return stack.length ? stack[stack.length - 1].page : 'home';
}

function useCurrentPage() {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    currentPage,
  );
}

// ---- The ? button and the guide --------------------------------------------------------

/** The ? button. Sits top left on every page, next to the house (or the logo on the home page). */
export function GuideButton({ big = false }: { big?: boolean }) {
  const [open, setOpen] = useState(false);
  const page = useCurrentPage();
  const count = useOpenNoteCount(page, open);
  return (
    <>
      <button className={'btn guide-btn' + (big ? ' big-sq' : '')} onClick={() => setOpen(true)} aria-label="Guide and notes for this page" title="Guide">
        <span className="guide-q">?</span>
        {big && <span className="sq-label">Guide</span>}
        {count > 0 && <span className="guide-count">{count}</span>}
      </button>
      {open && (
        <Suspense fallback={null}>
          <GuideSheet page={page} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}

/**
 * The guide for the page on screen, opened from a menu instead of the ? button (The Field's chip). Drawn at the top of
 * the page: inside the menu's own layer it couldn't cover the logo (Dec 22).
 */
export function GuideLauncher({ open, onClose }: { open: boolean; onClose: () => void }) {
  const page = useCurrentPage();
  if (!open) return null;
  return createPortal(
    <Suspense fallback={null}>
      <GuideSheet page={page} onClose={onClose} />
    </Suspense>,
    document.body,
  );
}

function useOpenNoteCount(page: GuidePage, open: boolean) {
  // Re-read whenever the guide closes, so the little number stays right.
  return useMemo(() => (open ? 0 : loadNotes().filter((n) => n.page === page && !n.done).length), [page, open]);
}
