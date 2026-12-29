// Downloads the official NXL rulebook PDFs and turns them into structured JSON, one file per book,
// in src/rules/data. Run with `npm run rules:update` whenever the NXL posts a new rulebook.
// Set RULES_PDF_DIR to a folder of already-downloaded PDFs (named <id>.pdf) to skip downloading.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseNxl } from '../src/rules/parse.ts';
import { pdfLines } from '../src/rules/pdfText.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const books = JSON.parse(readFileSync(join(root, 'scripts/rulebooks.json'), 'utf8'));
const outDir = join(root, 'src/rules/data');
mkdirSync(outDir, { recursive: true });

async function getPdf(book) {
  const dir = process.env.RULES_PDF_DIR;
  if (dir && existsSync(join(dir, book.id + '.pdf'))) return readFileSync(join(dir, book.id + '.pdf'));
  const res = await fetch(book.pdf);
  if (!res.ok) throw new Error(`Download failed for ${book.title}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

for (const book of books) {
  const pdf = await getPdf(book);
  const pages = await pdfLines(await getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise);
  const head = pages[0].map((l) => l.text).join(' ');
  const year = (head.match(/20\d\d/) || [''])[0];
  const chapters = parseNxl(pages);
  const ruleCount = chapters.reduce((n, c) => n + c.sections.reduce((k, s) => k + s.rules.length, 0), 0);
  const out = {
    id: book.id,
    title: book.title,
    subtitle: book.subtitle,
    year,
    page: book.page,
    pdf: book.pdf,
    extracted: new Date().toISOString().slice(0, 10),
    chapters,
  };
  writeFileSync(join(outDir, book.id + '.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(`${book.title} ${year}: ${chapters.length} chapters, ${ruleCount} rules`);
}
