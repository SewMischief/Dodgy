// Goldy, Jan 1, 2027: off the break, Pro teams spread over three avenues, "2-1-2, 2-2-1, 1-2-2", never 3 on a side, and losing one "happens about half the time".
// Five on five with only computer players, on every layout. split: teams that broke another way. way: how many a team loses on the way to its first bunkers, with how
// often it's nobody, one, or more. by5: out in the first 5 seconds. Before, it was 1.6 and 2.0. you: with you on the team, a third one on the side you're lined up for.
// Defensive teams pick their own spots, and keep to 2 on a side too. three: teams with a third one there at once, in the first 8 seconds. Before, it was 1 in 14.
// RUNS=40 a layout is enough to compare two versions. 10 swings by about .15.
const RUNS = +(process.env.RUNS ?? 10);
module.exports = [['_Pro', `(()=>{const oldR=Math.random,oldT=takeOver;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};takeOver=e=>e;
opt.mode='match';opt.size=5;opt.recap=false;opt.div=4;opt.marker='electro';const key=boxKey(),was=opt[key],bad=[],n=[0,0,0];let teams=0,way=0,by5=0,split=0,you=0;
const where=p=>{const o=p.ai.open.b;return o===homes[p.side]||o.y>42&&o.y<74?1:o.y<60?2:0};
try{for(let l=0;l<LAYOUTS.length;l++){loadLayout(l);for(let r=0;r<${RUNS};r++){opt[key]=r%5;startMatch();
  // with you on the team
  if(opt[key]!==2){const mine=opt[key]<2?2:0;if(P.filter(p=>!p.side&&p.ai&&where(p)===mine).length>1)you++}
  // and then with nobody but computer players
  const old=P.slice(0,5);for(const p of old)p.ai=brain(4,p.ai?p.ai.style:'center');setOpening(0,new Set());for(const p of old)plan(p,null);setLanes(new Set([P[5]]));lineUp(0,new Set());watch=true;
  for(const t of[0,1]){const c=[0,0,0];for(const p of P)if(p.side===t)c[where(p)]++;if(!['2-1-2','2-2-1','1-2-2'].includes(c.join('-')))split++}
  while(phase!=='live')tick(1/60);const there=new Set(),lost=[0,0],out=[0,0],seen=new Set();
  for(let i=0;i<300&&phase==='live';i++){tick(1/60);for(const p of P){if(p.out){if(!seen.has(p)){seen.add(p);out[p.side]++;if(!there.has(p))lost[p.side]++}}else if(p.ai.state==='cover')there.add(p)}}
  for(const t of[0,1]){teams++;way+=lost[t];by5+=out[t];n[Math.min(2,lost[t])]++}}}
 const o={teams,split,you,way:+(way/teams).toFixed(2),nobodyOneMore:n.map(v=>Math.round(100*v/teams)),by5:+(by5/teams).toFixed(2)};
 if(split)bad.push('split');if(you)bad.push('you');if(o.way>1.1||o.way<.35)bad.push('way');if(o.by5>1.25)bad.push('by5');return{...o,bad}}
finally{Math.random=oldR;takeOver=oldT;opt[key]=was;opt.recap=true;watch=false;toMenu()}})()`],
['_Pro, defensive', `(()=>{const oldR=Math.random,oldT=takeOver,ways=[opt.way0,opt.way1];let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};takeOver=e=>e;
opt.mode='match';opt.size=5;opt.recap=false;opt.div=4;opt.marker='electro';opt.way0='auto';opt.way1='hold';const bad=[],where=b=>!b||b===homes[1]||b.y>42&&b.y<74?1:b.y<60?2:0;let teams=0,three=0;
try{for(let l=0;l<LAYOUTS.length;l++){loadLayout(l);for(let r=0;r<${RUNS};r++){startMatch();while(phase!=='live')tick(1/60);let most=0;
  for(let i=0;i<480&&phase==='live';i++){tick(1/60);if(i%15===0){const c=[0,0,0];for(const p of P)if(p.side&&!p.out)c[where(bunkerBy(p,3))]++;most=Math.max(most,c[0],c[2])}}
  teams++;if(most>2)three++}}
 if(three>teams*.03)bad.push('three on a side');return{teams,three,bad}}
finally{Math.random=oldR;takeOver=oldT;[opt.way0,opt.way1]=ways;opt.recap=true;toMenu()}})()`]];
