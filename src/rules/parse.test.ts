import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBook, rulesIn } from './parse.ts';
import { pageLines, type PdfLine } from './pdfText.ts';
import { buildIndex, search } from './search.ts';
import type { Chapter, Rulebook } from './types.ts';

const parts = ['Players', 'Gear', 'Field', 'Start', 'Hits'];
const long = (what: string) => `Everyone on the ${what} list has to do what the head referee says, all of the time.`;
/** A page of lines, top to bottom. */
const page = (lines: string[]): PdfLine[] => lines.map((text, i) => ({ x: 50, y: 700 - i * 14, text }));
const words = (cs: Chapter[]) => cs.flatMap((c) => c.sections).flatMap((s) => [...(s.intro ?? []), ...s.rules.flatMap((r) => r.blocks)]).map((b) => b.text).join('\n');
const book = (chapters: Chapter[], byPage?: boolean): Rulebook => ({ id: 'x', title: 'X', subtitle: '', year: '', page: '', pdf: '', extracted: '', byPage, chapters });

const chapter = (p: string, c: number) => page([
  `${c + 1}. ${p}`, 'Some loose words.', `${c + 1}.1 ${long(p)}`, '1. A list', '2. inside a rule', `${c + 1}.2 ${long(p)}`, `${c + 1}.2.1 Smaller ${p} rule`, `${c + 1}.3 ${long(p)}`,
]);

test('an added rulebook numbered 1, 1.1, and 1.1.1 keeps its own chapters and rules, past its contents list', () => {
  const contents = page(parts.flatMap((p, c) => [`${c + 1}. ${p}`, `${c + 1}.1 First`, `${c + 1}.2 Second`]));
  const r = parseBook([contents, ...parts.map(chapter)])!;
  assert.equal(r.byPage, false);
  const real = r.chapters.filter((c) => c.num !== '0');
  assert.deepEqual(real.map((c) => c.title), parts);
  assert.equal(rulesIn(real), 15);
  assert.deepEqual(real[1].sections[0].rules[1].blocks.map((b) => [b.num, b.text]), [[undefined, long('Gear')], ['2.2.1', 'Smaller Gear rule']]);
  assert.match(words(real), /inside a rule/);
});

test('one with no numbers is split by page, and loses nothing', () => {
  const pages = parts.map((p) => page([p, long(p), `${p} rule 10.3 says stop.`]));
  const r = parseBook(pages)!;
  assert.equal(r.byPage, true);
  assert.deepEqual(r.chapters.map((c) => c.title), ['Page 1', 'Page 2', 'Page 3', 'Page 4', 'Page 5']);
  for (const l of pages.flat()) assert.ok(words(r.chapters).includes(l.text), l.text);
  // Its page numbers aren't rule numbers: a number is looked for in the words.
  const index = buildIndex(book(r.chapters, true));
  assert.equal(search(index, '10.3').length, 5);
  assert.equal(search(index, '0.3').length, 0);
  assert.equal(search(index, '2.1').length, 0);
});

test('a header on every page goes, but not the same sentence at the edge of pages in different places', () => {
  const pages = parts.map((p, i) => [{ x: 50, y: 760, text: 'Made Up League 2027' }, ...page([p, long(p)]), { x: 50, y: 300 - i * 20, text: 'Ask the referee.' }]);
  const text = words(parseBook(pages)!.chapters);
  assert.ok(!text.includes('Made Up League'));
  assert.equal(text.match(/Ask the referee/g)?.length, 5);
});

test('a scan has no words, and a number printed twice still gets one mark each', () => {
  assert.equal(parseBook([[], []]), null);
  const twice = parts.map(chapter);
  twice[2] = [...twice[2], ...page([`3.3 ${long('Again')}`]).map((l) => ({ ...l, y: 100 }))];
  const { chapters } = parseBook(twice)!;
  const nums = chapters.flatMap((c) => c.sections.flatMap((s) => [s.num, ...s.rules.map((r) => r.num)]));
  assert.equal(new Set(nums).size, nums.length);
  buildIndex(book(chapters)); // throws on a number used twice
});

test('two columns are read one after the other', () => {
  const item = (x: number, y: number, s: string) => ({ x, y, w: 220, s });
  const col = (x: number, off: number, name: string) => Array.from({ length: 12 }, (_, i) => item(x, 700 - off - i * 14, `${name} ${i}`));
  const lines = pageLines([...col(45, 0, 'left'), ...col(320, 3, 'right')], 612).map((l) => l.text);
  assert.deepEqual([lines[0], lines[11], lines[12], lines[23]], ['left 0', 'left 11', 'right 0', 'right 11']);
  assert.equal(pageLines(col(45, 0, 'one').map((i) => ({ ...i, w: 400 })), 612).length, 12);
});
