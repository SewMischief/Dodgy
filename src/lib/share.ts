import type { Layout } from './types';
import { newId } from './store';

// Share a layout as a copy-and-paste code or as a .dodgy.json file.
const PREFIX = 'DODGY1:';

export function layoutToCode(l: Layout): string {
  const json = JSON.stringify({ v: 1, name: l.name, bunkers: l.bunkers, zones: l.zones });
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return PREFIX + btoa(bin);
}

export function codeToLayout(text: string): Layout {
  const t = text.trim();
  let data: { name?: string; bunkers?: Layout['bunkers']; zones?: Layout['zones'] };
  if (t.startsWith(PREFIX)) {
    const bin = atob(t.slice(PREFIX.length).replace(/\s+/g, ''));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    data = JSON.parse(new TextDecoder().decode(bytes));
  } else {
    data = JSON.parse(t);
  }
  if (!Array.isArray(data.bunkers)) throw new Error('That does not look like a Dodgy layout.');
  const now = Date.now();
  return {
    id: newId(),
    name: (data.name || 'Imported layout') + '',
    createdAt: now,
    updatedAt: now,
    bunkers: data.bunkers,
    zones: Array.isArray(data.zones) ? data.zones : [],
  };
}

export async function shareLayoutFile(l: Layout): Promise<'shared' | 'downloaded'> {
  const json = JSON.stringify({ v: 1, name: l.name, bunkers: l.bunkers, zones: l.zones }, null, 2);
  const fileName = (l.name || 'layout').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') + '.dodgy.json';
  const file = new File([json], fileName, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: l.name });
      return 'shared';
    } catch {
      /* fall back to download */
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}
