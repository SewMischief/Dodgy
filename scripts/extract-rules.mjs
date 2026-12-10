// Downloads the official NXL rulebook PDFs and turns them into structured JSON, one file per book,
// in src/rules/data. Run with `npm run rules:update` whenever the NXL posts a new rulebook.
// Set RULES_PDF_DIR to a folder of already-downloaded PDFs (named <id>.pdf) to skip downloading.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pdfLines } from './pdf-lines.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const books = JSON.parse(readFileSync(join(root, 'scripts/rulebooks.json'), 'utf8'));
const outDir = join(root, 'src/rules/data');
mkdirSync(outDir, { recursive: true });

const CHAPTER = /^(\d{1,2})\s+([A-Z0-9][A-Za-z0-9 ,'’&\-–/():]+)$/;
const SECTION = /^(\d{1,2}\.\d{1,2})\.?\s+(.+)$/;
const RULE = /^(\d{1,2}\.\d{1,2}\.\d{1,2}(?:\.\d{1,2})*)\.?\s*(.*)$/;
const ITEM = /^([a-z]\)|•|-|\d+\))\s+/;
const isUpper = (s) => s === s.toUpperCase() && /[A-Z]/.test(s);

function clean(s) {
  return s
    .replace(/[ﬁ]/g, 'fi')
    .replace(/[ﬂ]/g, 'fl')
    .replace(/ /g, ' ')
    .replace(/(\d+)-\s+s\s*e\s*c\s*o\s*n\s*d/g, '$1-second')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function parse(pages) {
  // Skip the cover and table of contents: the body starts at the first "1 TITLE" line that is not a contents line.
  const lines = [];
  for (const [pi, page] of pages.entries()) {
    for (const l of page) {
      const t = l.text.trim();
      if (/\.{5,}/.test(t)) continue; // contents leaders
      if (/^\d{1,3}$/.test(t) && l.x > 400) continue; // page numbers
      if (/^(st|nd|rd|th)$/.test(t)) continue; // superscripts
      lines.push({ ...l, text: t, page: pi + 1 });
    }
  }
  const start = lines.findIndex((l) => /^1\s+[A-Z]/.test(l.text) && lines.some((m) => m.page === l.page && /^1\.1\s/.test(m.text)));
  const body = lines.slice(start);

  const chapters = [];
  let ch = null;
  let sec = null;
  let rule = null; // current top-level rule (x.y.z)
  let block = null; // current paragraph inside the rule
  let lastKind = '';

  const newSection = (num, title, page) => {
    sec = { num, title: clean(title), page, intro: [], rules: [] };
    ch.sections.push(sec);
    rule = null;
    block = null;
  };

  let prev = null;
  for (const l of body) {
    const t = l.text;
    const p0 = prev;
    prev = l;
    let m;
    if ((m = t.match(CHAPTER)) && l.x < 60 && isUpper(m[2].split(' ')[1] ?? m[2]) && Number(m[1]) === (ch ? Number(ch.num) + 1 : 1)) {
      ch = { num: m[1], title: clean(m[2]), page: l.page, sections: [] };
      chapters.push(ch);
      sec = null;
      rule = null;
      block = null;
      lastKind = 'chapter';
      continue;
    }
    if (!ch) continue;
    if (lastKind === 'chapter' && isUpper(t) && !SECTION.test(t) && !RULE.test(t)) {
      ch.title = clean(ch.title + ' ' + t);
      continue;
    }
    if ((m = t.match(SECTION)) && l.x < 60 && !RULE.test(t) && m[1].split('.')[0] === ch.num && isUpper(m[2].replace(/\d+V\d+/gi, ''))) {
      newSection(m[1], m[2], l.page);
      lastKind = 'section';
      continue;
    }
    if (lastKind === 'section' && isUpper(t) && l.x < 60 && !RULE.test(t)) {
      sec.title = clean(sec.title + ' ' + t);
      continue;
    }
    if (!sec) newSection(ch.num + '.0', ch.title, l.page);
    if ((m = t.match(RULE)) && l.x < 140) {
      const printed = m[1];
      const parts = printed.split('.');
      // The source sometimes misnumbers a block (e.g. Pro 6.6 printed as 15.1.x). File it under the section it sits in.
      let num = printed;
      if (parts.slice(0, 2).join('.') !== sec.num && !sec.num.endsWith('.0')) num = [sec.num, ...parts.slice(2)].join('.');
      const depth = parts.length - 3;
      if (depth === 0) {
        rule = { num, page: l.page, blocks: [] };
        if (num !== printed) rule.printed = printed;
        sec.rules.push(rule);
      } else if (!rule) {
        rule = { num: num.split('.').slice(0, 3).join('.'), page: l.page, blocks: [] };
        sec.rules.push(rule);
      }
      block = { depth, num: depth ? num : undefined, text: clean(m[2]) };
      if (depth && num !== printed) block.printed = printed;
      rule.blocks.push(block);
      lastKind = 'rule';
      continue;
    }
    // Lettered items, bullets and table rows start their own line inside the current rule.
    const tableRow = / {3}/.test(l.text) && !ITEM.test(t);
    if (ITEM.test(t) || tableRow || !block) {
      const target = rule ? rule.blocks : sec.intro;
      const depth = block ? Math.min((block.num ? block.depth : block.depth) + (block.item ? 0 : 1), 3) : 1;
      block = { depth: tableRow ? Math.max(1, depth) : depth, text: clean(t), item: !tableRow, table: tableRow || undefined };
      target.push(block);
      lastKind = 'text';
      continue;
    }
    // A clear vertical gap on the same page starts a new paragraph.
    if (p0 && p0.page === l.page && p0.y - l.y > 22) {
      const target = rule ? rule.blocks : sec.intro;
      block = { depth: block.depth, text: clean(t) };
      target.push(block);
      continue;
    }
    // Plain continuation of the previous line.
    block.text = /\w-$/.test(block.text) ? block.text + clean(t) : clean(block.text + ' ' + t);
    lastKind = 'text';
  }
  // Tidy: drop helper flags, give empty sections a note.
  for (const c of chapters)
    for (const s of c.sections) {
      for (const r of s.rules) for (const b of r.blocks) delete b.item;
      for (const b of s.intro) delete b.item;
      if (!s.intro.length) delete s.intro;
    }
  return chapters;
}

async function getPdf(book) {
  const dir = process.env.RULES_PDF_DIR;
  if (dir && existsSync(join(dir, book.id + '.pdf'))) return readFileSync(join(dir, book.id + '.pdf'));
  const res = await fetch(book.pdf);
  if (!res.ok) throw new Error(`Download failed for ${book.title}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

for (const book of books) {
  const pdf = await getPdf(book);
  const pages = await pdfLines(pdf);
  const head = pages[0].map((l) => l.text).join(' ');
  const year = (head.match(/20\d\d/) || [''])[0];
  const chapters = parse(pages);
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
