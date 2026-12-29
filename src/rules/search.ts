import MiniSearch, { type SearchResult } from 'minisearch';
import type { Rule, RuleBlock, RuleDoc, Rulebook } from './types.ts';
import { TOPICS } from './topics.ts';

const blockText = (blocks: RuleBlock[]) => blocks.map((b) => (b.num ? b.num + ' ' : '') + b.text).join('\n');

export const ruleKey = (bookId: string, num: string) => `${bookId}:${num}`;

function docFor(book: Rulebook, chapterIdx: number, sectionIdx: number, rule: Rule | null): RuleDoc {
  const ch = book.chapters[chapterIdx];
  const sec = ch.sections[sectionIdx];
  const text = rule ? blockText(rule.blocks) : blockText(sec.intro ?? []);
  const hay = `${sec.title}\n${text}`;
  const topics = TOPICS.filter((t) => t.match.test(hay)).map((t) => t.id);
  const tags = TOPICS.filter((t) => topics.includes(t.id))
    .map((t) => `${t.label} ${t.words}`)
    .join(' ');
  const num = rule ? rule.num : sec.num;
  return {
    id: ruleKey(book.id, num),
    num,
    printed: rule?.printed,
    chapter: ch.num,
    chapterTitle: ch.title,
    section: sec.num,
    sectionTitle: sec.title,
    text,
    tags,
    topics,
  };
}

export function bookDocs(book: Rulebook): RuleDoc[] {
  const docs: RuleDoc[] = [];
  book.chapters.forEach((ch, ci) =>
    ch.sections.forEach((sec, si) => {
      if (sec.intro?.length) docs.push(docFor(book, ci, si, null));
      for (const r of sec.rules) docs.push(docFor(book, ci, si, r));
    }),
  );
  return docs;
}

export interface BookIndex {
  byPage?: boolean;
  docs: RuleDoc[];
  byId: Map<string, RuleDoc>;
  mini: MiniSearch<RuleDoc>;
}

const STOP = new Set(['the', 'a', 'an', 'of', 'to', 'and', 'or', 'in', 'on', 'is', 'it', 'be', 'by', 'for', 'at', 'with', 'what', 'if', 'when', 'can', 'does', 'do', 'i', 'my', 'their', 'his', 'her']);

export function buildIndex(book: Rulebook): BookIndex {
  const docs = bookDocs(book);
  const mini = new MiniSearch<RuleDoc>({
    fields: ['num', 'printed', 'sectionTitle', 'chapterTitle', 'text', 'tags'],
    storeFields: ['id'],
    processTerm: (term) => {
      const t = term.toLowerCase();
      return STOP.has(t) ? null : t;
    },
    searchOptions: {
      boost: { num: 4, tags: 2.5, sectionTitle: 2, chapterTitle: 0.5 },
      prefix: (term) => term.length > 2,
      fuzzy: (term) => (term.length > 4 ? 0.2 : false),
      combineWith: 'AND',
    },
  });
  mini.addAll(docs);
  return { byPage: book.byPage, docs, byId: new Map(docs.map((d) => [d.id, d])), mini };
}

export interface Hit {
  doc: RuleDoc;
  terms: string[];
}

/** Search one rulebook. A bare number like "10.3" jumps to that rule; words search text and topic tags. */
export function search(index: BookIndex, query: string): Hit[] {
  const q = query.trim();
  if (!q) return [];
  if (/^\d+(\.\d+)*\.?$/.test(q)) {
    const n = q.replace(/\.$/, '');
    // Split by page, the numbers aren't the book's own, so look for the one in its words.
    if (index.byPage) {
      const at = new RegExp(`(^|[^\\d.])${n.replace(/\./g, '\\.')}(?!\\d)`);
      return index.docs.filter((d) => at.test(d.text)).slice(0, 60).map((doc) => ({ doc, terms: [n] }));
    }
    return index.docs
      .filter((d) => d.num === n || d.num.startsWith(n + '.') || d.printed === n || d.printed?.startsWith(n + '.') || d.text.includes('\n' + n + ' '))
      .slice(0, 60)
      .map((doc) => ({ doc, terms: [] }));
  }
  let res: SearchResult[] = index.mini.search(q);
  if (res.length === 0) res = index.mini.search(q, { combineWith: 'OR' });
  return res.slice(0, 60).map((r) => ({ doc: index.byId.get(r.id as string)!, terms: r.terms }));
}
