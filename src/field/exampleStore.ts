// Keeps Field Day's example layouts (examples.ts) on the device.
import { loadLayout, saveLayout } from '../lib/store';
import type { Examples } from '../sandbox/SandboxScreen';
import { exampleLayouts, needsExample } from './examples';

/** Puts in any example that's missing or out of date. Runs as Field Day opens. */
export async function addExamples(): Promise<void> {
  for (const l of exampleLayouts()) if (needsExample(await loadLayout(l.id), l)) await saveLayout(l);
}

/** For the shelf: which fields are examples, and how to put one back the way it came. */
const ORDER = exampleLayouts().map((l) => l.id);
export const examples: Examples = {
  title: '2026 NXL layouts',
  ids: ORDER,
  duels: exampleLayouts().filter((l) => l.startBoxes).map((l) => l.id),
  has: (id) => ORDER.includes(id),
  reset: async (id) => {
    const l = exampleLayouts().find((x) => x.id === id);
    if (l) await saveLayout(l);
  },
};
