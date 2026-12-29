import type { Chapter, Rule, RuleBlock, Rulebook, Section } from './types.ts';
import type { PdfLine } from './pdfText.ts';

// Turns a rulebook PDF's lines into chapters and numbered rules. The NXL's books are read when the app is built
// (scripts/extract-rules.mjs), and an uploaded one on the device (upload.ts), which may be printed any way at all.

type Line = PdfLine & { page: number };
/** A block as it's read: `item` says a lettered item or bullet started it. */
type Draft = RuleBlock & { item?: boolean };
type Building = Section & { intro: RuleBlock[] };

const CHAPTER = /^(\d{1,2})\s+([A-Z0-9][A-Za-z0-9 ,'’&\-–/():]+)$/;
const SECTION = /^(\d{1,2}\.\d{1,2})\.?\s+(.+)$/;
const RULE = /^(\d{1,2}\.\d{1,2}\.\d{1,2}(?:\.\d{1,2})*)\.?\s*(.*)$/;
const ITEM = /^([a-z]\)|•|-|\d+\))\s+/;
const isUpper = (s: string) => s === s.toUpperCase() && /[A-Z]/.test(s);

function clean(s: string): string {
  return s
    .replace(/[ﬁ]/g, 'fi')
    .replace(/[ﬂ]/g, 'fl')
    .replace(/ /g, ' ')
    .replace(/(\d+)-\s*s\s*e\s*c\s*o\s*n\s*d/g, '$1-second')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** The NXL's own way of printing: "1 REGULATIONS", "1.1 INFORMATION", then 1.1.1. Whatever comes before chapter 1 is left out. */
export function parseNxl(pages: PdfLine[][]): Chapter[] {
  // Skip the cover and table of contents: the body starts at the first "1 TITLE" line that is not a contents line.
  const lines: Line[] = [];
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

  if (start < 0) return [];
  const chapters: Chapter[] = [];
  let ch: Chapter | null = null;
  let sec: Building | null = null;
  let rule: Rule | null = null; // current top-level rule (x.y.z)
  let block: Draft | null = null; // current paragraph inside the rule
  let lastKind = '';

  const newSection = (to: Chapter, num: string, title: string, page: number): Building => {
    const s: Building = { num, title: clean(title), page, intro: [], rules: [] };
    to.sections.push(s);
    rule = null;
    block = null;
    return s;
  };

  let prev: Line | null = null;
  for (const l of body) {
    const t = l.text;
    const p0 = prev;
    prev = l;
    let m: RegExpMatchArray | null;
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
      sec = newSection(ch, m[1], m[2], l.page);
      lastKind = 'section';
      continue;
    }
    if (lastKind === 'section' && sec && isUpper(t) && l.x < 60 && !RULE.test(t)) {
      sec.title = clean(sec.title + ' ' + t);
      continue;
    }
    if (!sec) sec = newSection(ch, ch.num + '.0', ch.title, l.page);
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
      const depth: number = block ? Math.min(block.depth + (block.item ? 0 : 1), 3) : 1;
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
    block.text = join(block.text, t);
    lastKind = 'text';
  }
  return tidy(chapters);
}

/** Goes on with a paragraph from the line above. */
const join = (text: string, more: string) => (/\w-$/.test(text) ? text + clean(more) : clean(text + ' ' + more));

/** Takes out the helper flags, numbers printed with nothing after them, and empty loose text. */
function tidy(chapters: Chapter[]): Chapter[] {
  for (const s of chapters.flatMap((c) => c.sections)) {
    s.rules = s.rules.filter((r) => r.blocks.some((b) => b.text));
    for (const b of [...(s.intro ?? []), ...s.rules.flatMap((r) => r.blocks)] as Draft[]) delete b.item;
    if (!s.intro?.length) delete s.intro;
  }
  return chapters;
}

// ---- Uploaded books -----------------------------------------------------------------------------

const wordsIn = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const blocksOf = (c: Chapter) => c.sections.flatMap((s) => [...(s.intro ?? []), ...s.rules.flatMap((r) => r.blocks)]);
const wordsOf = (c: Chapter) => blocksOf(c).reduce((n, b) => n + wordsIn(b.text), 0);
export const rulesIn = (chapters: Chapter[]) => chapters.reduce((n, c) => n + c.sections.reduce((k, s) => k + s.rules.length, 0), 0);

const isContents = (l: PdfLine) => /\.{5,}/.test(l.text);

/** The PDF's lines without contents lists, page numbers, and a header or footer: the same words in the same place on most pages. */
function textLines(pages: PdfLine[][]): Line[][] {
  const edges = (p: PdfLine[]) => [...p.slice(0, 2), ...p.slice(-2)];
  const spot = (l: PdfLine) => `${l.y} ${l.text.replace(/\d+/g, '#').trim()}`;
  const seen = new Map<string, number>();
  for (const p of pages) for (const t of new Set(edges(p).map(spot))) seen.set(t, (seen.get(t) ?? 0) + 1);
  const repeats = (l: PdfLine) => pages.length >= 4 && seen.get(spot(l))! > pages.length * 0.6;
  return pages.map((p, i) => p
    .filter((l) => !isContents(l) && !(edges(p).includes(l) && (/^\s*(page )?\d{1,3}\s*$/i.test(l.text) || repeats(l))))
    .map((l) => ({ ...l, text: l.text.trim(), page: i + 1 })));
}

/** Loose lines as paragraphs: a wider gap, a line that stopped short, a bullet, or a number starts a new one. */
function paragraphs(lines: Line[]): RuleBlock[] {
  const gaps = lines.slice(1).map((l, i) => (l.page === lines[i].page ? lines[i].y - l.y : 0)).filter((g) => g > 0).sort((a, b) => a - b);
  const usual = gaps[Math.floor(gaps.length / 4)] ?? 0;
  const full = Math.max(...lines.map((l) => l.text.length));
  const out: RuleBlock[] = [];
  lines.forEach((l, i) => {
    const p = lines[i - 1];
    const short = p && p.text.length < full * 0.6 && /^[\p{Lu}\d]/u.test(l.text);
    const starts = !p || short || (p.page === l.page && Math.abs(p.y - l.y) > usual * 1.25) || ITEM.test(l.text) || /^\d{1,2}([.)]|(\.\d{1,2})+)\s/.test(l.text);
    if (starts) out.push({ depth: ITEM.test(l.text) ? 1 : 0, text: clean(l.text) });
    else out[out.length - 1].text = join(out[out.length - 1].text, l.text);
  });
  return out.filter((b) => b.text);
}

const NUMBERED = /^(?:(?:section|chapter|article|part|rule)\s+)?(\d{1,2})\s*[.:)–—-]?\s+(\S.{0,70})$/i;
const UNDER = /^(\d{1,2})\.(\d{1,2})((?:\.\d{1,2})*)[.)]?\s+(.*)$/;

/**
 * Other leagues' way: "1. Players" or "Section 1: Players", then 1.1, 1.2, and 1.2.1 under it. A line only starts a chapter
 * when it's the next number and its first rule is what's numbered next, so a numbered list inside a rule doesn't.
 */
function parseNumbered(lines: Line[]): Chapter[] {
  const heads = lines.map((l) => (/[.;,]$/.test(l.text) || UNDER.test(l.text) ? null : l.text.match(NUMBERED)));
  const under = lines.map((l) => l.text.match(UNDER));
  const opens = (n: number, i: number) => {
    if (Number(heads[i]?.[1]) !== n) return false;
    const next = under.slice(i).find((m) => m);
    return !!next && Number(next[1]) === n && Number(next[2]) <= 1 && !next[3];
  };
  const run = (from: number): number[] => {
    const at = [from];
    for (let i = from + 1; i < lines.length; i++) if (opens(at.length + 1, i)) at.push(i);
    return at;
  };
  // A contents list has the same lines, so of the runs with the most chapters, the last one is the book.
  let at: number[] = [];
  heads.forEach((_, i) => {
    if (!opens(1, i)) return;
    const r = run(i);
    if (r.length >= at.length) at = r;
  });
  return at.map((from, k): Chapter => {
    const [, num, title] = heads[from]!;
    const sec: Building = { num: num + '.0', title: clean(title), page: lines[from].page, intro: [], rules: [] };
    const loose: Line[] = [];
    let block: RuleBlock | null = null;
    let last: Line | null = null;
    for (const l of lines.slice(from + 1, at[k + 1])) {
      const m = l.text.match(UNDER);
      if (m && m[1] === num) {
        const depth: number = m[3] ? m[3].split('.').length - 1 : 0;
        block = { depth, ...(depth && { num: `${num}.${m[2]}${m[3]}` }), text: clean(m[4]) };
        if (!depth || !sec.rules.length) sec.rules.push({ num: `${num}.${m[2]}`, page: l.page, blocks: [block] });
        else sec.rules[sec.rules.length - 1].blocks.push(block);
      } else if (!block) loose.push(l);
      else if (ITEM.test(l.text) || (last?.page === l.page && last.y - l.y > 22)) {
        const own: RuleBlock = { depth: Math.min(block.depth + (block.num || !ITEM.test(l.text) ? 1 : 0), 3), text: clean(l.text) };
        sec.rules[sec.rules.length - 1].blocks.push((block = own));
      } else block.text = join(block.text, l.text);
      last = l;
    }
    sec.intro = paragraphs(loose);
    return { num, title: sec.title, page: sec.page, sections: [sec] };
  });
}

/** When its rules aren't numbered in a way we know: a chapter for each page, and a "rule" for each paragraph on it. */
const byPage = (pages: Line[][]): Chapter[] =>
  pages.map((lines, i) => {
    const n = String(i + 1);
    const rules = paragraphs(lines).map((b, k): Rule => ({ num: `${n}.${k + 1}`, page: i + 1, blocks: [b] }));
    return { num: n, title: 'Page ' + n, page: i + 1, sections: rules.length ? [{ num: n + '.0', title: 'Page ' + n, page: i + 1, rules }] : [] };
  });

/** Highlights, notes, and jumps go by number, so one printed twice gets a mark of its own. */
function eachOnce(chapters: Chapter[]): Chapter[] {
  const naming = () => {
    const used = new Set<string>();
    // Each number remembers how far it got, so thousands of the same one don't start over every time.
    const next = new Map<string, number>();
    return (num: string) => {
      let n = num;
      let i = next.get(num) ?? 2;
      while (used.has(n)) n = `${num} (${i++})`;
      next.set(num, i);
      used.add(n);
      return n;
    };
  };
  const head = naming();
  const own = naming();
  for (const c of chapters) c.num = head(c.num);
  for (const s of chapters.flatMap((c) => c.sections)) {
    s.num = own(s.num);
    for (const r of s.rules) r.num = own(r.num);
  }
  return chapters;
}

/** Enough of a book to be worth its numbers: a few chapters, with the words spread over them. */
function goodBook(chapters: Chapter[], words: number): boolean {
  const each = chapters.map(wordsOf);
  return chapters.length >= 3 && rulesIn(chapters) >= 10 && each.reduce((a, b) => a + b, 0) > words * 0.6 && Math.max(...each) < words * 0.6;
}

/** Any rulebook. `byPage` says its numbers couldn't be used, and nothing at all means the PDF has no words in it. */
export function parseBook(pages: PdfLine[][]): { chapters: Chapter[]; byPage: boolean } | null {
  const text = textLines(pages);
  const all = text.flat();
  const words = all.reduce((n, l) => n + wordsIn(l.text), 0);
  if (words < 50) return null;
  for (const chapters of [parseNxl(pages), parseNumbered(all)]) {
    if (!goodBook(chapters, words)) continue;
    // What's printed before chapter 1 (a letter, or what changed this year) stays too.
    const [{ page }] = chapters;
    const before = paragraphs(text.slice(0, page - 1).filter((_, i) => pages[i].filter(isContents).length < 3).flat());
    const front: Chapter = { num: '0', title: 'Before the rules', page: 1, sections: [{ num: '0.0', title: 'Before the rules', page: 1, intro: before, rules: [] }] };
    return { chapters: eachOnce([...(wordsOf(front) > 20 ? [front] : []), ...chapters]), byPage: false };
  }
  return { chapters: byPage(text), byPage: true };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown) => (Array.isArray(v) ? v.filter(isObj) : []);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const pageOf = (v: unknown) => (Number.isInteger(v) ? (v as number) : 1);

/** A book that came from somewhere else, with only what Rules shows and no links. Null when there's nothing to read in it. */
export function cleanBook(v: unknown, id: string): Rulebook | null {
  if (!isObj(v)) return null;
  const blocks = (x: unknown): RuleBlock[] =>
    list(x).filter((b) => str(b.text)).map((b) => ({ depth: Math.min(Math.max(Number(b.depth) || 0, 0), 3), ...(str(b.num) && { num: str(b.num) }), ...(str(b.printed) && { printed: str(b.printed) }), ...(b.table === true && { table: true }), text: str(b.text) }));
  const chapters = list(v.chapters).map((c, i): Chapter => ({
    num: str(c.num) || String(i + 1),
    title: str(c.title),
    page: pageOf(c.page),
    sections: list(c.sections).map((s): Section => {
      const intro = blocks(s.intro);
      const rules = list(s.rules).map((r): Rule => ({ num: str(r.num), ...(str(r.printed) && { printed: str(r.printed) }), page: pageOf(r.page), blocks: blocks(r.blocks) }));
      return { num: str(s.num), title: str(s.title), page: pageOf(s.page), ...(intro.length && { intro }), rules };
    }),
  }));
  if (!chapters.some((c) => blocksOf(c).length)) return null;
  return { id, title: str(v.title).slice(0, 200), subtitle: '', year: '', page: '', pdf: '', extracted: str(v.extracted).slice(0, 40), ...(v.byPage === true && { byPage: true }), chapters: eachOnce(chapters) };
}
