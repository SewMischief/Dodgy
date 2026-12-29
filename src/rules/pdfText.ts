import type { PDFDocumentProxy } from 'pdfjs-dist';

// Turns a PDF into text lines with their left edge, for parse.ts. Used by scripts/extract-rules.mjs, and by upload.ts on
// the device. It only gets an already open PDF, so nothing here loads the PDF reader.

export interface PdfLine {
  /** Left edge and height on the page, in PDF points. y goes up. */
  x: number;
  y: number;
  text: string;
}

interface Item { x: number; y: number; w: number; s: string }
interface Row { y: number; items: Item[] }

/** Ordinal superscripts ("1st") sit a little higher than their line. */
const isSup = (it: Item) => /^(st|nd|rd|th)$/.test(it.s.trim());

function rowsOf(items: Item[]): Row[] {
  const rows: Row[] = [];
  // Superscripts go in after the rest, so they join their line.
  for (const it of [...items].sort((a, b) => Number(isSup(a)) - Number(isSup(b)))) {
    const near = isSup(it) ? 8 : 2.5;
    let row = rows.filter((r) => Math.abs(r.y - it.y) < near).sort((a, b) => Math.abs(a.y - it.y) - Math.abs(b.y - it.y))[0];
    if (!row) rows.push((row = { y: it.y, items: [] }));
    row.items.push(it);
  }
  for (const r of rows) r.items.sort((a, b) => a.x - b.x);
  return rows.sort((a, b) => b.y - a.y);
}

function lineOf(r: Row): PdfLine {
  let text = '';
  let end: number | null = null;
  for (const it of r.items) {
    if (end !== null) {
      const gap = it.x - end;
      if (gap > 1.5 && !isSup(it) && !text.endsWith(' ') && !it.s.startsWith(' ')) text += gap > 25 ? '   ' : ' ';
    }
    text += it.s;
    end = it.x + it.w;
  }
  return { x: Math.round(r.items[0].x), y: Math.round(r.y), text: text.replace(/\s+$/, '') };
}

/** Where a page printed in two columns splits, or null for an ordinary page: plenty of lines on both sides of an empty strip near the middle. */
function gutter(rows: Row[], width: number): number | null {
  let best: { at: number; across: number } | null = null;
  for (let at = width * 0.44; at <= width * 0.56; at += width * 0.01) {
    let [left, right, across] = [0, 0, 0];
    for (const r of rows) {
      if (r.items.some((it) => it.x < at + 5 && it.x + it.w > at - 5)) across++;
      else {
        if (r.items[0].x < at) left++;
        if (r.items[r.items.length - 1].x > at) right++;
      }
    }
    if (Math.min(left, right) >= 8 && Math.min(left, right) > across * 2 && across < (best?.across ?? Infinity)) best = { at, across };
  }
  return best?.at ?? null;
}

/** One page's lines, in reading order. */
export function pageLines(items: Item[], width: number): PdfLine[] {
  const rows = rowsOf(items);
  const at = gutter(rows, width);
  if (at === null) return rows.map(lineOf);
  // Whole-width lines (a heading) go first where they sit above both columns, and the rest after them.
  const wide = rows.filter((r) => r.items.some((it) => it.x < at && it.x + it.w > at));
  const inCols = items.filter((it) => !wide.some((r) => r.items.includes(it)));
  const left = rowsOf(inCols.filter((it) => it.x < at)).map(lineOf);
  const right = rowsOf(inCols.filter((it) => it.x >= at)).map(lineOf);
  // The right column's left edge counts as the page's, so its rule numbers are found too.
  const shift = Math.min(...right.map((l) => l.x)) - Math.min(...left.map((l) => l.x));
  const top = Math.max(left[0].y, right[0].y);
  return [
    ...wide.filter((r) => r.y > top).map(lineOf),
    ...left,
    ...right.map((l) => ({ ...l, x: l.x - shift })),
    ...wide.filter((r) => r.y <= top).map(lineOf),
  ];
}

export async function pdfLines(doc: PDFDocumentProxy): Promise<PdfLine[][]> {
  const pages: PdfLine[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const [left, , right] = page.view;
    const items: Item[] = [];
    for (const it of (await page.getTextContent()).items) {
      if ('str' in it && it.str.trim()) items.push({ x: it.transform[4], y: it.transform[5], w: it.width, s: it.str });
    }
    pages.push(pageLines(items, right - left));
    page.cleanup();
  }
  return pages;
}
