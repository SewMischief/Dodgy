import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { NO_SIGNAL } from './own.ts';
import { parseBook, rulesIn } from './parse.ts';
import { pdfLines } from './pdfText.ts';
import type { Rulebook } from './types.ts';

// Reads a rulebook PDF on the device: it isn't sent anywhere. This file brings the PDF reader (about 1.9 MB) with it, so it's only
// loaded when someone picks a PDF (library/Rulebooks.tsx), and it's left out of the offline copy (vite.config.ts).

const MAX_MB = 60;
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export interface ReadBook {
  book: Rulebook;
  has: string;
  /** Pages with no words on them, only a picture. */
  pictures: number;
}

/** Throws an Error with words for the person. */
export async function readPdf(file: File, id: string): Promise<ReadBook> {
  if (file.size > MAX_MB * 1e6) throw new Error(`That PDF is over ${MAX_MB} MB. Try a smaller copy.`);
  // Asked for first: once the reader has failed to start, it won't try again until Dodgy is reopened.
  if (!(await fetch(workerUrl).catch(() => null))?.ok) throw new Error(NO_SIGNAL);
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise.catch((e: Error) => {
      if (e.name === 'PasswordException') throw new Error('That PDF is locked with a password. Save a copy without one, and add that.');
      if (e.name === 'InvalidPDFException') throw new Error('That file isn’t a PDF, or it’s damaged.');
      throw new Error('That PDF couldn’t be read. Try saving it again as a new PDF.');
    });
    const pages = await pdfLines(doc);
    const read = parseBook(pages);
    if (!read) throw new Error('That PDF is only pictures of pages, so there are no words to read. Try one where you can select the words.');
    const { chapters, byPage } = read;
    return {
      book: { id, title: file.name, subtitle: '', year: '', page: '', pdf: '', extracted: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), byPage: byPage || undefined, chapters },
      has: byPage ? many(chapters.length, 'page') : `${many(chapters.length, 'chapter')}, ${many(rulesIn(chapters), 'rule')}`,
      pictures: pages.filter((p) => !p.length).length,
    };
  } finally {
    void task.destroy();
  }
}
