import { get, set } from 'idb-keyval';

// Bookmarks, highlights and notes on rules. Saved on this device only, so they work offline.
export type MarkColor = 'yellow' | 'orange' | 'pink' | 'purple' | 'blue' | 'green';

export interface RuleMark {
  bookmark?: boolean;
  color?: MarkColor;
  note?: string;
  at: number;
}

export type Marks = Record<string, RuleMark>;

const KEY = 'rules:marks';

export async function loadMarks(): Promise<Marks> {
  return ((await get(KEY)) as Marks | undefined) ?? {};
}

export async function saveMarks(m: Marks): Promise<void> {
  await set(KEY, m);
}

export const isEmptyMark = (m: RuleMark | undefined) => !m || (!m.bookmark && !m.color && !m.note?.trim());

export const MARK_COLORS: { id: MarkColor; label: string }[] = [
  { id: 'yellow', label: 'Yellow' },
  { id: 'orange', label: 'Orange' },
  { id: 'pink', label: 'Pink' },
  { id: 'purple', label: 'Purple' },
  { id: 'blue', label: 'Blue' },
  { id: 'green', label: 'Green' },
];
