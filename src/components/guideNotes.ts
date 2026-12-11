import type { GuidePage } from '../lib/guide';
import { guideId } from '../lib/renames';

// ---- Fix notes (saved on this iPad) ----------------------------------------------------

export interface FixNote {
  id: string;
  page: GuidePage;
  spot?: string;
  text: string;
  at: number;
  done?: boolean;
}

export const NOTES_KEY = 'dodgy:fixnotes';
export const SETUP_KEY = 'dodgy:setupdone';

export function loadNotes(): FixNote[] {
  try {
    // Fix notes written before Study was renamed Review keep pointing at the same page.
    return (JSON.parse(localStorage.getItem(NOTES_KEY) ?? '[]') as FixNote[]).map((n) => ({ ...n, page: guideId(n.page) as GuidePage }));
  } catch {
    return [];
  }
}
export function saveNotes(n: FixNote[]) {
  localStorage.setItem(NOTES_KEY, JSON.stringify(n));
}

/** All open notes as plain text, grouped by page, ready to paste into a chat. */
