import { lazy, Suspense, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import type { GuidePage } from '../lib/guide';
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

// ---- The guide ----

/** The guide for the page on screen: a page of the menu it was opened from. */
export function GuideLauncher({ open, onClose }: { open: boolean; onClose: () => void }) {
  const page = useCurrentPage();
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <GuideSheet page={page} onClose={onClose} />
    </Suspense>
  );
}
