// How sure a call is. Scout only saves what was plainly said to have happened (Goldy: never make false data about what
// someone did or didn't do). Negated, only tried, asked, or about someone else: it stays words. After a word Scout
// doesn't know it's offered, but off.
//
// `m` is a call in signs (signsOf in voice.ts): lower case, no punctuation or marks ("didnt"), with names swapped for
// signs of the same length: @ a player, # a bunker, & a team. A piece of it is `short`: each sign once, and one space
// between words and at each end.

/** Why it isn't simply saved: it didn't happen, nobody is sure it did, it's someone else, or a word Scout doesn't know. */
export type Doubt = 'not' | 'might' | 'who' | { word: string };

export const short = (m: string) => ` ${m.replace(/([@#&])\1+/g, '$1').replace(/ +/g, ' ').trim()} `.replace(/^ +$/, ' ');
const any = (...lists: string[]) => new RegExp(String.raw`\b(?:${lists.join('|')})\b`);

const NOT = any('not|no|never|nobody|none|nothing|neither|nor|without|away with|cannot|unable|fail(?:s|ed|ing)?', '(?:is|was|are|were|do|does|did|has|have|had|could|would|should|must|need)nt|cant|wont|aint');
const MIGHT = any(
  'almost|nearly|(?:should|could|would|might|must)(?:ve|a)?|may|will|hell|shell|itll|theyll|gonna|wanna|(?:about|close|ready|used|meant) to|supposed|on (?:his|her|their|the) way',
  // "Going to snake 1" is a run. "Going to get shot" hasn't happened.
  String.raw`going to (?!(?:the|their|our|his|her|that|this|own|far|other) )\w+`,
  String.raw`tr(?:y|ies|ied|ying)|attempt\w*|want(?:s|ed|ing)?|need(?:s|ed)?|hop(?:es?|ed|ing)|plan(?:s|ned|ning)?|intend\w*|fak(?:es?|ed|ing)|refus\w*|threaten\w*|ask(?:s|ed|ing)?`,
);
/** A guess, an "if", a habit, or another point: wherever it is, nothing in the call is sure. */
const GUESS = any(
  'if|or|unless|whether|think(?:s|ing)?|thought|guess(?:ing)?|maybe|perhaps|possibly|probably|(?:un)?likely|(?:looks?|looked|sounds?) like|seem(?:s|ed)?|appear(?:s|ed)?|hopefully|apparently|supposedly',
  'unsure|(?:not|pretty) sure|no (?:idea|way)|(?:dont|do not) know|who knows|wonder|imagine|assume|believe|hard to (?:say|tell)|always|usually|normally|typically|sometimes|often|(?:like|love|tend|prefer)s',
  '(?:every|each) (?:time|point|game|match)|(?:next|last|previous|other|another|first) (?:point|game|match)|(?:last|previous|earlier) (?:penalty|flag)|(?:next|last|other|another) time|in (?:warm ?ups?|practice)',
  // "Until Holland is out" hasn't come yet. "Until he got shot" has.
  String.raw`(?:until|till?) (?:[@&]|\w+) (?:is|are|gets?|goes|makes?|has|have|wins?|loses?|can)`,
);
const ASKED = /^ (?:(?:and|so|then|but|wait|hey) )*(?:(?:was|is|are|were|did|does|do|has|have|had|can|could|will|would|should)(?:nt)? (?:[@#&]|he|she|it|they|that|there|this|their|the|we|you|any\w*|some\w*) |(?:how|why|where|what|which|who|whose) )/;
const PERSON = any('guys?|somebody|someone|nobody|everybody|everyone|anybody|anyone|whoever|who|him|them|they(?:re|ve|d|ll)?|players?|teammates?|dudes?|kids?|man|men|opponents?|people|persons?|others|we|weve|us|you(?:re|ve)?');

const STEMS =
  'go|com|run|mov|bump|push|slam|jump|hopp?|crawl|roll|head|work|sprint|rush|charg|dash|climb|peel|land|stay|play|post|camp|settl|slid|div|hid|cross|swing|switch|rotat|shift|hustl|return|transition|retreat|sneak|creep|step|delay|extend|wrap|scrambl|dump|beelin|book|haul|blast|bolt|rac|dart|pop|tuck|sit|stand|hold|start|set|mak|tak|reach|hit|enter|fill|secur|claim|grab|walk|squeez|slip|drop|fall|fight|battl|trickl|filter|cut|cruis|get|break|back|bounc|dig';
/** Getting somewhere, or being there. Not a bare "go" or "get": that's telling them to. */
const MOVES = String.raw`(?:${STEMS})[bdgkmnprt]?(?:e?s|e?d|ing)|went|gone|ran|came|got|gotten|made|took|taken|slid|dove|fell|flew|flies|snuck|crept|sat|stood|held|swung|hid|broke|broken|stuck|fought|crossed|dug|set|cut`;
const MOVING = new RegExp(`^(?:${MOVES})$`);
/** Small words that change nothing about what happened. */
const PLAIN = new Set(
  (
    'a an the this that these those it its thats theres heres there here he she hes shes his her hers their our my own i im ive is are was were be been being am has have had do does did ' +
    'and then now so well ok okay oh alright yeah yes yep um uh in on at to into onto inside behind from off up down over through across along back out with of as for ' +
    'just already finally still again also too both all only even really actually instead correction sorry wait immediately instantly eventually quickly quick fast slowly slow early late later straight directly barely ' +
    'first second third last next other right left deep wide low high long hard clean safely safe alone solo away after far farther further side sideline middle way number run move alive see saw ' +
    'ref refs referee says said say called calls shooting firing laning'
  ).split(' '),
);
/** Ways to point at someone, or to say that they made it. */
const LEAD_INS = [
  /\b(?:weve got|we have|we got|ive got|i have|i got|(?:i|we|you)(?: can)? see|(?:i|we) saw|guys?|players?|kids?|man|dudes?) (?=@)/g,
  /\b(?:able|managed|manages) to (?:get|go|make it|make|run|move|reach|bump|slide|crawl|dive) |\b(?:did|does) (?=get )get /g,
  /\bhits? (?:his|her|their) (?:spot|mark|bunker) |\bhits? a (?:slide|dive) (?=(?:in)?to )/g,
  // "Bunkered in at snake 1" is being there. "Bunkered in snake 1" may be shot up close, so that asks.
  /\bbunker(?:s|ed) (?:up|down|in(?= (?:at|behind) ))|\bcheck(?:s|ed) (?:in|up)(?= at )/g,
  // "Got shot running the wire". "Get shot" is "got shot", misheard.
  /\b(?:got|gets|is|was|hes|shes) (?:out|shot|hit|clipped|killed|eliminated|elimd|elimmed|tagged) $|\bget $/g,
  /\bcalls? (?:him|her|them) $/g,
  /(?<=@.*) (?:first|second|third|last|next|only|other) (?:somebody|guy|player|man)(?= $| (?:in|into|to|at|on|up|out|over|down) )/g,
  /\b(?:with|makes?|made|making|takes?|took|taking|gets?|got|does|did) (?:an?|the|his|her|that|another) (?:(?:big|nice|great|good|quick|fast|slow|long|short|late|early|hard|clean|huge|perfect|first|second|next|last|strong|little) )?(?:bump|move|run|push|slide|dive|jump|crawl|sprint|dash|rotation|switch) /g,
];
/** Said about someone, these could mean two things: "reaching out to snake 1", "goes down in snake 1", "Holland, move up to snake 1" (told to), "Holland's side is out", "making a run on snake 2", "wrapping snake 1". */
const EITHER = /\b(?:(?:move|run|push|rush) on|wrap\w*)(?= $)|\breach\w* out\b|\b(?:goes|going|went|gone|is|was|hes|shes) down(?= (?:in|at|on|by|behind|inside) $)|(?<=@ )(?:move|run|side)\b/;

/** The words before something, in its own part of the sentence. */
export function leadOf(m: string, at: number): string {
  let from = 0;
  for (const s of m.slice(0, at).matchAll(/\b(?:((?<!thing )but|because|cause|cuz|although|though|while|whereas|until|till|so)|when|as|before|after|once|since)\b/g))
    // "When Holland got there": only a new part once something was said before it. "Turned around before snake 1" isn't one.
    if (s[1] || (/[@#]/.test(m.slice(0, s.index)) && m.slice(s.index + s[0].length, at).trim())) from = s.index + s[0].length;
  return short(m.slice(from, at));
}

/** What the words before something make of it. Nothing: it plainly happened. `named`: the call says who. */
export function doubtIn(lead: string, named: boolean): Doubt | undefined {
  // Up to another bunker, it's about getting there: "trying to get to snake 2, gets shot".
  const near = named ? short(lead.slice(lead.lastIndexOf('#') + 1)) : lead;
  // Right after it, the words before it tell too: "missed snake 1 shot".
  const told = near.trim() ? near : lead;
  if (NOT.test(near)) return 'not';
  if (MIGHT.test(near)) return 'might';
  const plain = (t: string) => LEAD_INS.reduce((s, re) => s.replace(re, ' '), t);
  if (PERSON.test(plain(lead)) || (!named && /&|\b(?:i|im|ive|my)\b/.test(lead))) return 'who';
  const word = told.match(EITHER)?.[0] ?? plain(told).split(' ').find((w) => w && !/^[@#&]+$/.test(w) && !PLAIN.has(w) && !MOVING.test(w));
  return word === undefined ? undefined : named ? { word } : 'who';
}

/** A call with no name in it is about the picked player only when nothing after it says it's someone else ("Out goes Woodward"). */
export function aboutThem(after: string): boolean {
  const t = short(after.split(/\b(?:by|but|because|cause|cuz|while|when|before|after|so)\b/)[0]);
  if (PERSON.test(t) || t.includes('&')) return false;
  const words = t.trim().split(' ').filter(Boolean);
  return words.every((w, i) => PLAIN.has(w) || MOVING.test(w) || /^[@#]$|ly$|ing$|^\d+$/.test(w) || /^(?:an?|the|in|on|at|off|of|from|to|with|his|her|their|for|and)$/.test(words[i - 1] ?? ''));
}

/** Why nothing in the call is sure, whatever it says: asked, guessed, or "everyone but Holland". */
export function doubtOfAll(m: string, raw: string): Doubt | undefined {
  const t = short(m);
  if (/\?\s*$/.test(raw) || ASKED.test(t) || GUESS.test(t)) return 'might';
  return /\b(?:everybody|everyone|all|nobody|none|anybody|anyone|them|somebody)\b.* but @|\b(?:except|besides|other than|apart from)\b/.test(t) ? 'who' : undefined;
}

const NOUN_BEFORE = /\b(?:an?|the|no|his|her|their|my|our|another|any|one|nice|good|great|big|huge|first|best|bad|long|clean|clear|easy|dead|lucky|that|what|perfect|solid|same|crazy|sick|insane) $/;
const OWNED = '(?:an?|the|that|this|his|her|their|our|my|your|another|any|every|no|&)';
const WHICH = '(?:#|own|other|same|far|farther|further|opposing|teams?|sides?|opponents?|enemys?|first|second|third|last|next|final|only|left|right|back|front|deep|wide|low|high|short|tight|quick|fast|slow|hard|early|late|straight|middle|center|open|up|down)';
/** "The snake 1 shot", "his last shot", "has snake 1 shot": one to take, not one that hit. Unless it's where he got shot: "in the snake 1 shot". */
const TO_TAKE = new RegExp(String.raw`(?:\b(in|at|to|into|behind|inside|from|by|off|on) )?\b${OWNED} (?:${WHICH} )*${WHICH} $`);
const HAS_IT = /\b(?:has|have|had|got|gets|takes?|taking|took|holds?|holding|held|with|on|for|shooting|shoots) (?:# (?:to|and|or) )?# $/;
/** Whether the shot said after these words is only one to take, or may be. */
function toTake(before: string): boolean | 'maybe' {
  const m = before.match(TO_TAKE);
  if (m) return m[1] && !(m[1] === 'on' && before.endsWith('# ')) ? 'maybe' : true;
  return HAS_IT.test(before) && 'maybe';
}
const TO_THEM = /\b(?:got|gets|get|getting|gotten|was|were|is|are|been|being|hes|shes)(?: (?:just|already|finally|also|now|then|again|almost|nearly|not|never|even|actually|really|immediately|instantly|quickly|both|all|still|straight|right|clearly|definitely|probably))* $/;
/** What a shot or a hit went into: "hit the snake", "shot a lane". */
const INTO = /^ (?:[@#&]|\d+|an?|the|his|her|their|our|my|your|this|that|these|those|some|any|all|both|him|them|it|us|me|you|guys?|somebody|someone|nobody|everybody|everyone|anyone|players?|paint|balls?|lanes?|soup|well|good|great|accurate|over|across|through|into|towards?|at|up|on [@#&]|on (?:his|him|her|them|target|point)) /;
const AFTER_HIT = /^ (?:$|(?:in|on|off|by|while|when|as|because|before|after|during|with|from|and|then|out|right|early|late|later|again|already|first|just|immediately|instantly|quickly|quick|almost|\w+ing) )/;
/** "Holland shot first", "shot right at him", "shot from the hip": he may have done the shooting. */
const HE_SHOT = /^ (?:first|by (?:him|her|them)sel(?:f|ves)|(?:right|just|straight) (?:at|past|over|by|through|into|around|behind|under|above|wide)|in the air|out (?:of )?the (?:gate|box)) /;
const HE_FIRED = /^ (?:with|from (?:the hip|his|her|their)|on the (?:run|move|fly)) /;

/**
 * Where the call says someone is out. Not "out of paint", "hit his spot", or "a nice shot". `ask`: only maybe an out, and
 * this says why.
 */
export function outWord(m: string): { at: number; end: number; ask?: string } | undefined {
  let maybe: { at: number; end: number; ask: string } | undefined;
  for (const w of m.matchAll(/\b(?:out|hit|eliminated|elimd|elimmed|dead|gone|shot|tagged|bounced|clipped|killed|dies|died)\b/g)) {
    const at = w.index;
    const end = at + w[0].length;
    const is = isOut(w[0], short(m.slice(0, at)), short(m.slice(end)));
    if (is === true) return { at, end };
    if (is) maybe ??= { at, end, ask: is };
  }
  return maybe;
}

/** `before` and `after`: the words around it. A string is why it's only maybe an out. */
function isOut(w: string, before: string, after: string): boolean | string {
  if (w === 'out') {
    if (/^ (?:of (?!the (?:game|point|match) )|(?:to|into|onto|wide|there|here|front|in front|in the (?:open|middle|gap)|towards?|past|around|loud|hot|slow|strong|clean|alive|alone) |by (?:him|her|them)sel(?:f|ves) )/.test(after)) return false;
    if (/\b(?:an?|the|two|him|her|it|guys?|somebody|someone|nobody|everybody|everyone|anybody|anyone|them|players?|man|@) $/.test(before)) return /@ (?:.* )?$/.test(before) && /(?:@|\b(?:first|second|third|last|next|only|other) (?:somebody|guy|player|man)|\bcalls? (?:him|her|them)) $/.test(before);
    if (/\b(?:got|gets?|getting|went|go(?:es|ing)?|(?:made|makes) it) $/.test(before)) return 'unless that means out of the box';
    if (/^ (?:on|in|by|along|down|near) (?:the |his |her |their )?(?:wire|highway|tape|edge|line|sidelines?|corner|flank) /.test(after)) return 'unless that means where they are';
    // "Calls snake 1 out", "called out the snake".
    if (/\b(?:call(?:s|ed|ing)?|yell\w*|point\w*) # $/.test(before) || (/\bcalled $/.test(before) && /^ (?:[#&]|the|an?|his|her|their|our|where|that) /.test(after))) return false;
    return !new RegExp(String.raw`\b(?:(?!taken|taking|took|called|set)(?:${MOVES})|times?|watch|look(?:s|ing)?|way|lean\w*|stick\w*|peek\w*|hang\w*|hung|spread\w*|stretch\w*|help\w*|figure\w*|find|found|calls|calling|yell\w*|point\w*|wait\w*|bail\w*|sell\w*|sold|too?k|takes|taking) $`).test(before);
  }
  if (w === 'dead') return !/^ (?:on(?! (?:the|#) )|on the (?:money|spot|mark)|in the water|center|space|zone|box|shot|stop|even|last|ahead|set|silent|quiet|straight|eye|tired|beat|serious|wrong|asleep|broke|exhausted) /.test(after) && !/\b(?:an?|the) $/.test(before);
  if (w === 'gone') return !/^ (?:to|into|up|down|back|over|across|through|around|past|wide|out|inside|towards?|for|left|right|with|the|his|after|missing) /.test(after) && !/\b(?:has|have|had|ive|weve) $/.test(before);
  // "Dies into snake 1" is "dives into", misheard.
  if (w === 'dies' || w === 'died') return !/^ (?:down|off|out|into|(?:in )?to) /.test(after);
  if (w === 'bounced') return !/^ (?:one|an?|the|his|her|off|it|them|paint|balls?|to|into|up|back|over|out|down|around|across|from|right|left|in) /.test(after) && !/\b(?:it|that|paint|balls?|one|shot|hit) $/.test(before) && 'unless the paint bounced off';
  if (/^ (?:checks?|markers?|by (?:the |a )?refs?) /.test(after)) return false;
  const take = (w === 'shot' || w === 'hit') && toTake(before);
  if (take || NOUN_BEFORE.test(before)) {
    if (w === 'hit' && /\b(?:took|takes|taking|got|gets|getting) (?:\w+ ){1,4}$/.test(before)) return 'unless the paint bounced off';
    return take === 'maybe' && 'unless that’s a shot to take';
  }
  if (TO_THEM.test(before)) {
    // "Getting shot at" isn't being hit. "Got shot at snake 1" is.
    if (/^ at /.test(after)) return /^ at (?:#|the (?:break|start|gate|box|horn|buzzer|end|corner)) /.test(after) && !/\bgetting $/.test(before);
    return !/^ up /.test(after) || /\b(?:got|gets) $/.test(before);
  }
  // "Shot over the top by Moran".
  if (/^ (?:over|off|through|across|around) (?:\w+ ){1,3}by [@&]/.test(after)) return true;
  if (/\b(?:has|have|had) $/.test(before) || INTO.test(after)) return false;
  if (HE_SHOT.test(after) || (w === 'shot' && HE_FIRED.test(after))) return 'unless they did the shooting';
  return AFTER_HIT.test(after) || `not sure about “${after.trim().split(' ')[0]}”`;
}

/** "Wasn't out", "never got shot", "far from out": said right before it, so it takes an out back. */
export const NOT_IT = /\b(?:not|never|isnt|wasnt|aint|hasnt|didnt|no longer|no|far from|long way from|anything but|nowhere near)(?: (?:get|got|been|be|being|really|actually|even|yet|ever|called|take|took|an?|the))* $/;
/** Said after an out: it wasn't one. */
export const STILL_IN = /\b(?:bounced|still (?:in|alive|up|playing)|back in|(?:kept|keeps) (?:on )?playing|no break|by (?:mistake|accident)|wrongly|refs? (?:missed|didnt see|never saw) (?:it|that|him|her)|(?:brought|brings?|puts?|lets?|sent|sends?|waved?s?|call(?:s|ed)) (?:him|her|them) back|(?:says?|said|call(?:s|ed)?|ruled|hes|shes|theyre|its|(?:he|she|they|it) (?:is|was|are|were))(?: (?:him|her|them|it|that|he|she|they|hes|shes|theyre|its|is|was|are|were|still|actually|all|good|now))* (?:good|clean|fine|ok|okay|alive|(?:in|no)(?= $))|(?:isnt|wasnt|not|didnt|doesnt|did not|does not|never)(?: (?:really|actually|even|a|an|the|good|get|got|clean))* (?:out|hit|shot|break|broke|pop|count|dead|eliminated|true)|(?:he|she|it|that|they)s? (?:not|isnt|wasnt|is not|was not|didnt|did not|doesnt)) (?=$|\w)/;

/** Leaving a bunker, passing it, or being near it isn't being there. */
const LEAVING = any('(?<!(?:went|goes|going|gone|ran|runs|running|breaks?|broke|moved|moves|the|to) )left', 'leav(?:es?|ing)', 'g(?:ives?|iving|ave) up(?: on)?', 'los(?:es?|t|ing)', 'abandon\\w*|skip\\w*|pass(?:es|ed|ing)?|past|from|off|near|beside|towards?|for|between|before|after|opposite|above|below|instead of', '(?:off|out|short|clear|front) of|next to|across from|(?:took|takes?|taking|taken|knock\\w*|clean\\w*|wip\\w*|pick\\w*) out', 'fight(?:s|ing)?|fought|battl(?:es?|ed|ing)|call(?:s|ed|ing)?(?: out)?');
const AIMED = any('shoot\\w*|shots?|shot|fir(?:es?|ed|ing)|lan(?:es?|ed|ing)|aim\\w*|fac(?:es?|ed|ing)|look\\w*|watch\\w*|cover\\w*|pin(?:s|ned|ning)|eyes|guns?');

/** Whether the words right before a bunker put them there: "left snake 1" and "shooting at snake 1" don't. */
function goesTo(lead: string): boolean {
  const aim = [...lead.matchAll(new RegExp(AIMED, 'g'))].pop();
  if (aim) {
    const since = lead.slice(aim.index + aim[0].length);
    if (/ (?:from|in|inside|behind|out of) $/.test(since)) return true;
    if (!new RegExp(String.raw`\b(?:${MOVES})\b`).test(since)) return false;
  }
  return !new RegExp(LEAVING.source + ' $').test(lead);
}

/** Said right after a bunker: it isn't where they are, but what they shoot at or watch ("the snake 1 lane", "the snake 1 guy"). */
const ITS = /^ (?:lanes?|gaps?|holes?|guys?|players?|man|men|kids?|dudes?|runners?|shooters?) /;
/** "Has snake 1 locked down": from somewhere else. */
const HAS = /\b(?:has|have|had|got|gets|keeps?|kept|keeping|holds?|holding|held) (?:(?:the|that|this|their|his|her|our) )?$/;
const COVERED = /^ (?:(?:all|totally|completely) )?(?:locked|shut|pinned|covered|contained|sealed|closed|on lock|honest|(?:in|down|back)(?= $)) /;
/** Said after a bunker: they didn't get there after all, or it's only an idea ("would be good"). */
const NOT_THERE = /^ (?:would|should|could|might|may|will|must|needs?|wouldve|shouldve|couldve) |\b(?:didnt|did not|never|couldnt|could not|doesnt|cant|not)(?: (?:quite|really|actually|even))* (?:make|made|reach|reached|get there|got there|get that far|there|quite) |\b(?:got|gets|was) (?:stopped|turned back) |\b(?:stopped|stops|came up|pulled up) short |\b(?:turned|turns|had to turn) (?:back|around) /;
/** They may have got there first: "but he got pushed back", "but bailed". */
const LEFT_IT = /\b(?:pushed|driven|forced|sent|came|comes?|coming|went|goes|go|going|ran|runs?|fell|falls?) (?:right |straight )?back\b|\b(?:pushed|forced|back(?:s|ed)) (?:off|out)\b|\bbail(?:s|ed|ing)?\b|\b(?:gave|gives?|giving) (?:it )?up\b|\bchang(?:es?|ed) (?:his|her|their) mind\b|\bstops?(?= $)/;
/** What they play, or what they're like, not where they are: "is our snake 1", "is a wall". */
const PLAYS = /\b(?:is|was|as|hes|shes) (?:our|their|your|my|an?)(?: \w+)? $|@ an? (?:\w+ )?$/;

/** Why they aren't simply at a bunker that was said. `lead`: the words before it, `own`: the ones that go with it ("our "), `then`: the ones after. */
export function doubtThere(lead: string, own: string, then: string, named: boolean): Doubt | 'left' | undefined {
  if (!goesTo(lead) || PLAYS.test(lead + own) || ITS.test(then) || (HAS.test(lead + own) && COVERED.test(then))) return 'left';
  if (/^ (?:shots?|hits?) /.test(then) && toTake(short(lead + own + '#'))) return 'left';
  if (NOT_THERE.test(then)) return 'not';
  // "Is in the snake", misheard, or what they play.
  const word = /\b(?:is|was|hes|shes) the $/.test(lead + own) ? 'is the' : then.match(LEFT_IT)?.[0];
  return doubtIn(lead, named) ?? (word ? { word } : undefined);
}

/** Said about a point somebody won: it didn't count. */
export const NO_POINT = /\b(?:re ?play\w*|redo\w*|overturned|reversed|rescinded|(?:took|taken|call(?:s|ed)?) (?:it |that |the point )?(?:back|off)|wav(?:es?|ed) (?:it )?off|chang(?:es?|ed) their minds?|(?:didnt|doesnt|wont|did not|does not) (?:count|stand)) /;

/** Said about a penalty: it didn't stand, or it's over. "Drew a penalty" is the other team's. */
export const WAVED_OFF = /\b(?:wav(?:e|es|ed|ing)|took|takes?|taken|pick(?:s|ed)?|call(?:s|ed)?|wip(?:es|ed)) (?:it |that |him |the flag |the penalty )?(?:off|back|up)\b|\b(?:overturned|rescinded|reversed|dropped|cancell?ed|erased|no (?:call|penalty|flag)|dr(?:ew|aws?|awn)|(?:did not|didnt|does not|doesnt) (?:stand|stick|count|hold)|chang(?:es?|ed) (?:their|his|her) minds?|off (?:his|her|their) (?:(?:major|minor) )?penalt(?:y|ies)|penalt(?:y|ies) (?:(?:is|was|has|been|now|all|finally|just|almost) )*(?:over|up|done|served|finished|ended|expired)|(?:back|returns?|returned|returning|comes?|came|coming) (?:on |in )?(?:from|off|after) (?:\w+ )?(?:(?:major|minor) )?penalt(?:y|ies)) /;

/** "Holland can see him": what he's able to do, not the bunker. That one comes after "the" or "to", or nothing says what he can do. */
export const ABLE = /(?<!\b(?:the|that|this|an?|our|their|his|her|my|your|own|other|far|farther|further|to|into|in|at|on|by|near|behind|inside|from|off|past|big|small|mini|baby|tall|snake|dorito|home|side|left|right|first|second|third|last|deep|takes?|took) +)\bcan(?= +(?!(?:and|then|but|off|on|in|at|with|for|by|to|after|before|while|when|as|early|late|quick|quickly|clean|alive|still (?:in|alive|up|there)|again|too|instead|now|first|side|shot|hit|out|dead|gone|is|was|\p{L}+ing)\b)\p{L})/gu;

const FEW = '(?:[1-5]|one|two|three|four|five)';
const MANY = String.raw`(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)`;
const COUNTS: Array<[RegExp, string]> = [
  [/\b(?:no|not) one\b/g, 'nobody'],
  [/\bevery one\b/g, 'everyone'],
  // "4 on 5", "7 for 1".
  [new RegExp(String.raw`\b${MANY} (?:on|for|v|vs|versus) ${FEW}\b`, 'g'), ' '],
  [new RegExp(String.raw`\b${MANY} (?:more )?(?:seconds?|secs?|minutes?|mins?|times|feet|foot|yards?|inch(?:es)?|points|percent|shots|balls|pods|hits|steps)\b`, 'g'), ' '],
  [new RegExp(String.raw`\b${MANY} (?:of (?:them|us|you|their|our|the|his|those|these)|(?:more |other )?(?:guys?|players?|people|bodies|men|man|dudes?|kids?))\b`, 'g'), 'somebody'],
  [new RegExp(String.raw`\b${FEW} (?:left|alive|remaining|more|each|apiece|outs|kills?|elims?|eliminations?)\b`, 'g'), 'somebody'],
  [new RegExp(String.raw`\b(some|any|each|the|that|this|which|another|last|first|second|third|only|next|other|got|gets?|lost|loses?|took|takes?|have|has|had|down|both|all|those|these) ${FEW}\b(?! point\b)`, 'g'), '$1 somebody'],
];

/** How many, or when, is never who: "one of them", "two guys", "4 on 5", "12 seconds left". `after`: words a number belongs to. */
export function noCounts(text: string, after: Set<string>): string {
  return COUNTS.reduce(
    (t, [re, to]) => t.replace(re, (all: string, ...rest: unknown[]) => {
      const at = rest.findIndex((x) => typeof x === 'number');
      const before = (rest[at + 1] as string).slice(0, rest[at] as number).trim().split(/\s+/).pop() ?? '';
      return after.has(before) || /^(?:number|#|point|moment|s)$/.test(before) ? all : to.replace('$1', String(rest[0]));
    }),
    text.replace(/\b\d{1,2}:\d\d\b/g, ' '),
  );
}
