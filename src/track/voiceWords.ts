// Scouting words that aren't bunkers (Goldy's dictionary, Dec 29): other ways to say someone is out, and small things
// worth counting. `text` everywhere here is lower case, with no punctuation and a space at each end.
import type { Fact } from './types';

/** Adding one takes a line here, its words in FACTS below, and its name in `Fact` (types.ts): the log, Stats, and the export follow. */
export const FACT_INFO: Record<Fact, { log: string; total: string }> = {
  top: { log: 'Shot over the top', total: 'Shots over the top' },
  soup: { log: 'Paint breaking in the barrel', total: 'Paint breaking in the barrel' },
  ref: { log: 'Checked by a ref', total: 'Ref checks' },
  wire: { log: 'Ran the wire', total: 'Ran the wire' },
  highway: { log: 'Ran the highway', total: 'Ran the highway' },
};

const RUN = String.raw`(?:run(?:s|ning)?|ran|tak(?:es?|ing)|took|goes|went|going|comes|came|coming) (?:(?:down|up|along|through) )?(?:the |his |her |their )?(?:(?:snake|dorito) )?`;
const FACTS: Array<[Fact, RegExp]> = [
  ['top', /(?<!\b(?:got|gets|get|was|were|is|are|been|being|getting) )\b(?:shoots|shooting|shot|firing|fires) (?:over|off) the top\b(?! by\b)|\bpop(?:s|ped|ping)? (?:over )?(?:the |his |her |their )?top\b/],
  ['soup', /\b(?:(?:shoots|shooting|shot|firing|has|had|got|is|all) )*soup\b|\b(?:(?:has|had|got) )?(?:a )?barrel breaks?\b|\b(?:(?:has|had) )?(?:paint )?(?:is |keeps )?(?:breaks|breaking|broke) (?:paint )?in (?:the|his|her|their) barrel\b/],
  ['ref', /\b(?:(?:gets?|got|getting|was|is|being) )?(?:paint )?(?:(?:checked|inspected) (?:out )?by (?:the |a )?refs?|(?:checked|inspected) out|(?:checked|inspected)(?! (?:out|his|her|their|the|on|up|down|in|behind)\b))\b|\b(?:gets? |got )?(?:a )?(?:paint|ref) checks?\b(?: on)?|\brefs? (?:checks|checked|inspects|inspected|is checking|checking)\b|\bcalled (?:him |her |them )?clean\b/],
  ['wire', new RegExp(String.raw`\b${RUN}wire\b`)],
  ['highway', new RegExp(String.raw`\b${RUN}highway\b`)],
];

/** What was said besides moves and outs, each with the words before it, and the call without them. */
export function takeFacts(text: string): { facts: Array<{ fact: Fact; before: string }>; rest: string } {
  const facts: Array<{ fact: Fact; before: string }> = [];
  // "The ref checks Moran out" is a look at Moran, not Moran out.
  let rest = text.replace(/\b(refs? (?:is )?(?:check|inspect)(?:s|ed|ing)?(?: (?!called|calls|is|was|he|she|they)\w+){1,2}?) out\b/g, '$1');
  for (const [fact, re] of FACTS)
    for (let m = rest.match(re); m; m = rest.match(re)) {
      if (!facts.some((f) => f.fact === fact)) facts.push({ fact, before: rest.slice(0, m.index) + ' ' });
      const after = rest.slice(m.index! + m[0].length)
        // "Over the top of snake 1", "shooting soup from snake 1": where they are.
        .replace(/^ (?:of|from|behind) /, ' in ')
        // "Shooting over the top at their snake 1": what they shot at.
        .replace(/^ (?:at|on|into|toward|towards) .*$/, (t) => (fact === 'soup' || (fact === 'top' && (/shoot|shot|fir|play/.test(m[0]) || /\b(?:their|other|far)\b/.test(t))) ? ' ' : t));
      rest = (rest.slice(0, m.index) + after).replace(/ +/g, ' ');
      if (!rest.startsWith(' ')) rest = ' ' + rest;
      if (!rest.endsWith(' ')) rest += ' ';
    }
  // "Checked, still in": already what a ref check means.
  if (facts.some((f) => f.fact === 'ref')) rest = rest.replace(/\b(?:and )?(?:he |she |they )?(?:is |s |was )?(?:still in|clean)\b/g, ' ').replace(/ +/g, ' ');
  return { facts, rest };
}

/** "E-Lims" and "G'd" written one way, and "clipped by", "bunkered by" as "shot by". */
export const plainOuts = (text: string) =>
  text
    .replace(/\be lim(?=s|d|med|inated|inates|\b)/g, 'elim')
    .replace(/\b(?:hit|clipped|killed|eliminated|elimd|elimmed|bunkered|tagged|gd) by\b/g, 'shot by')
    .replace(/\b(?:(?:gets|got|was|is) gd|(?:gets|got) bunkered(?! (?:up|down|in at|in behind)\b)|(?:was|is) bunkered(?! (?:up|down|in|behind|at)\b))\b/g, 'got shot');

/** Someone did it to the player named right after. */
const DID = /\b(?:gets?|got|getting|puts?|has|had)? ?(?:a |the )?(?:ball in on|(?:kill|elim|elimination|g) on)\b|\b(?:kills|elims|eliminates|clips|bunkers|gs|breaks|clipped|killed|elimd|elimmed|eliminated|bunkered|gd)\b/;
/** Heard without its "by", these say the opposite, so they're only suggested. "Breaks" can also be leaving the box. */
const EITHER_WAY = /\b(?:breaks|clipped|killed|elimd|elimmed|eliminated|bunkered|gd)\b/;

/** "Moran kills Holland", "a ball in on Holland": where the player who is out is named, and whether it could be the other way round. */
export function whoGotShot(text: string): { from: number; to: number; unsure: boolean } | undefined {
  const m = text.match(DID);
  if (!m) return;
  const to = m.index! + m[0].length;
  // The name has to come right after, give or take "number" or "the".
  const lead = text.slice(to).match(/^ ?(?:(?:number|#|the) )*/)![0].length;
  return { from: m.index!, to: to + lead, unsure: EITHER_WAY.test(m[0]) };
}

/** Both are out. Only a bare "trade", or one "with" someone: not "trades spots", "trades gunfights", or "trades balls". */
export const TRADE = /\b(?:trades?|traded|trading)(?: (?:outs?|eliminations|elims|kills|bodies))?(?= (?:with|at|in|on|off) | $)/;

/** After a ref check, "and he's out" is about the same player. */
export const THEN_OUT = /^(?:and )?(?:(?:he|she|they)(?:[’']?s|[’']re| is| was)? |is |was )?(?:called |calls (?:him|her|them) |pulled )?out\.?$/i;
