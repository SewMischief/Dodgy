// Turns a PDF into text lines (with their left edge) using pdf.js. Shared by the rulebook extractor.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export async function pdfLines(data) {
  const doc = await getDocument({ data: new Uint8Array(data), useSystemFonts: true, isEvalSupported: false }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const rows = [];
    // Ordinal superscripts ("1st") sit a little higher than their line: place them after the rest.
    const sup = (it) => /^(st|nd|rd|th)$/.test((it.str ?? it.s).trim());
    const items = tc.items.filter((it) => 'str' in it && it.str.trim());
    items.sort((a, b) => Number(sup(a)) - Number(sup(b)));
    for (const it of items) {
      const x = it.transform[4];
      const y = it.transform[5];
      const near = sup(it) ? 8 : 2.5;
      let row = rows
        .filter((r) => Math.abs(r.y - y) < near)
        .sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
      if (!row) rows.push((row = { y, items: [] }));
      row.items.push({ x, w: it.width, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    const lines = rows.map((r) => {
      r.items.sort((a, b) => a.x - b.x);
      let text = '';
      let end = null;
      for (const it of r.items) {
        if (end !== null) {
          const gap = it.x - end;
          if (gap > 1.5 && !sup(it) && !text.endsWith(' ') && !it.s.startsWith(' ')) text += gap > 25 ? '   ' : ' ';
        }
        text += it.s;
        end = it.x + it.w;
      }
      return { x: Math.round(r.items[0].x), y: Math.round(r.y), text: text.replace(/\s+$/, '') };
    });
    pages.push(lines);
  }
  return pages;
}
