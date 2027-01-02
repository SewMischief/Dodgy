import type { WalkItem, WalkSection } from '../components/WalkColumn';
import type { SandboxMode } from './store';

export interface ArrangedMenu {
  /** Overhead View: its own row at the top. */
  top?: WalkItem;
  sections: WalkSection[];
  /** Weather while it's open: shown as a small card at the bottom, never inside the menu. */
  weather?: { panel: WalkSection['extra']; close: () => void };
}

const has = (s: WalkSection, key: string) => s.items.some((i) => i.key === key);

/**
 * One order for the field menu in Build, Walk, and Plan, and for Dodgy's event Plan and Review (Goldy, Dec 22): Overhead View on top, then Show Layers, then
 * Options. The 2D and 3D views each hand over their own options (see useFieldMenuSections); this puts them in the
 * same places, so the menu doesn't move around between modes.
 *
 * - Minimap and Shot Dynamics are Options, not layers.
 * - Walk leaves out the side and flip switches for labels, unless one is on (else there'd be no way to turn it off).
 * - A Draw section's `adds` join its own "+" tiles: Plan in 3D adds zones and labels too.
 */
export function arrangeMenu(raw: WalkSection[], mode: SandboxMode): ArrangedMenu {
  const top = raw.flatMap((s) => s.items).find((i) => i.key === 'birdseye');
  // Found by a tile each always has: Field Day hides some of the others (lib/solo.ts).
  const layers = raw.find((s) => has(s, 'zones'));
  const options = raw.find((s) => has(s, 'slide'));
  const weatherOpen = !!options?.extra && options.extraName === 'weather';
  const weatherItem = options?.items.find((i) => i.key === 'weather');

  const sections = raw.map((s) => {
    if (s === layers) {
      const items = s.items
        .filter((i) => i.key !== 'shot' && i.key !== 'minimap' && !(mode === 'walk' && i.key.startsWith('name-') && !i.on))
        .map((i) => (i.key === 'name-side' ? { ...i, label: 'Labels on: ' + i.label } : i.key === 'name-flip' ? { ...i, label: 'Flip labels' } : i));
      return { ...s, items, extra: null };
    }
    if (s === options) {
      const items = s.items.filter((i) => i.key !== 'birdseye');
      const shot = layers?.items.find((i) => i.key === 'shot');
      if (shot) items.splice(items.findIndex((i) => i.key === 'weather') + 1, 0, shot);
      const mini = layers?.items.find((i) => i.key === 'minimap');
      const slide = items.findIndex((i) => i.key === 'slide');
      if (mini) items.splice(slide < 0 ? items.length : slide, 0, mini);
      return { ...s, items, extra: [layers?.extra, weatherOpen ? null : s.extra].filter(Boolean) };
    }
    return s.adds && s.items.length > 0 ? { ...s, items: [...s.items, ...s.adds] } : s;
  });
  return { top, sections, weather: weatherOpen && weatherItem ? { panel: options!.extra, close: weatherItem.onClick } : undefined };
}
