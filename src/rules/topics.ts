// Topic tags: everyday field words mapped to the rulebook's own wording, so a search for
// "wiping" or "bonus balling" lands on the right rule even though the rulebook says it differently.
// `words` are what people type; `match` finds the rules that cover the topic.

export interface Topic {
  id: string;
  label: string;
  words: string;
  match: RegExp;
}

export const TOPICS: Topic[] = [
  { id: 'wiping', label: 'Wiping', words: 'wiping wipe wiped wiper cleaning off a hit', match: /\bwip(e|es|ed|ing)\b/i },
  { id: 'playing-on', label: 'Playing on', words: 'playing on play on played on kept playing after hit', match: /\bplay(ing|s)? on\b(?! (the|a|an|their|his|her) )/i },
  { id: 'false-start', label: 'False start', words: 'false start early start broke early jumped the start touch back touchback start gate posting', match: /false start|touch back|start gate|start signal|posts? (of )?the(ir)? marker/i },
  { id: 'valid-hit', label: 'What counts as a hit', words: 'hit valid hit break bounce splatter spray smear gogged counts', match: /valid hit|definition of a hit|splatter|breaks? (on|upon)|bounce/i },
  { id: 'paint-check', label: 'Paint checks', words: 'paint check ref check checked check me', match: /paint check/i },
  { id: 'overshooting', label: 'Overshooting', words: 'overshooting bonus ball bonus balling lit up excessive shooting shooting eliminated player', match: /excessive shooting|clearly eliminated|shooting (at )?(an )?eliminated/i },
  { id: 'out-of-bounds', label: 'Out of bounds', words: 'out of bounds ob sideline tape boundary netting fell out', match: /out of bounds|outside the field|boundar/i },
  { id: 'buzzer', label: 'Buzzer and hanging', words: 'buzzer hang hung push the buzzer button base hit the buzzer', match: /buzzer/i },
  { id: 'penalty', label: 'Penalties', words: 'penalty penalties one for one 1 for 1 two for one 2 for 1 three for one 3 for 1 minor major gross flag yellow flag red flag', match: /penalt/i },
  { id: 'unsportsmanlike', label: 'Unsportsmanlike', words: 'unsportsmanlike swearing cursing fighting arguing contact chest bump abuse attitude taunting', match: /unsportsmanlike|physical contact|abusive|profan|obscen/i },
  { id: 'last-60', label: 'Last 60 seconds', words: 'last minute last 60 sixty seconds end of game end of match clock running out', match: /last 60|last sixty|60 seconds/i },
  { id: 'overtime', label: 'Overtime', words: 'overtime ot tie tied sudden death 1v1 3v3 shootout', match: /overtime|1v1|sudden death/i },
  { id: 'timeout', label: 'Timeouts', words: 'timeout time out break pause stoppage', match: /time ?outs?\b|game interruption/i },
  { id: 'chrono', label: 'Chrono and speed', words: 'chrono chronograph fps velocity hot shooting hot speed', match: /chrono|fps|velocity/i },
  { id: 'rate-of-fire', label: 'Rate of fire', words: 'ramping ramp bps rate of fire mode semi auto trigger', match: /ramp|bps|rate of fire|semi-automatic|trigger pull/i },
  { id: 'barrel-sock', label: 'Barrel socks', words: 'barrel sock barrel cover barrel bag plug', match: /barrel (sock|plug|cover)/i },
  { id: 'goggles', label: 'Goggles', words: 'goggles gogs goggs mask chinstrap chin strap lens visor', match: /goggle|chinstrap|chin strap/i },
  { id: 'communication', label: 'Coaching from the pit', words: 'coaching pit yelling signals communication radio phone electronic device ipad tablet', match: /communicat|electronic (surveillance|device|communication)|pit-area|pit area/i },
  { id: 'concede', label: 'Conceding', words: 'concede give up forfeit surrender point', match: /conced|forfeit/i },
  { id: 'sides', label: 'Switching sides', words: 'switch sides which side starting side start side pit side', match: /switch (which side|sides|ends)|switch ends|start(ing)? side|side of the field/i },
  { id: 'gear-drop', label: 'Dropped gear and pods', words: 'dropped pod drop lost gear pods loader hopper equipment left behind', match: /\bpods?\b|loader|separate themselves|abandoned/i },
  { id: 'field', label: 'Field and bunkers', words: 'field size grid start base layout bunker bunkers altering the field', match: /\bgrid\b|start base|field layout|alter(ing)? the (playing )?field|change the playing field|bunker/i },
  { id: 'roster', label: 'Rosters', words: 'roster players staff pickup lineup id card', match: /roster/i },
  { id: 'clothing', label: 'Clothing and colors', words: 'jersey uniform clothing pants colors yellow layers', match: /cloth|uniform|jersey/i },
  { id: 'scoring', label: 'Scoring and mercy', words: 'score scoring point mercy mercy rule game end point end', match: /mercy|point end|game end|awarded a point|point is awarded/i },
  { id: 'suspension', label: 'Suspensions', words: 'suspension suspended ejection ejected disqualified fine fines ban', match: /suspen|eject|disqualif|\bfined?\b|\bfines\b/i },
];

/** Topics shown as one-tap chips on the rulebook home. */
export const QUICK_TOPICS = ['wiping', 'playing-on', 'false-start', 'overshooting', 'paint-check', 'out-of-bounds', 'buzzer', 'penalty', 'last-60', 'overtime'];

export const topicById = (id: string) => TOPICS.find((t) => t.id === id);
