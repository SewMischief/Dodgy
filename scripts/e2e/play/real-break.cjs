// Goldy, Jan 1, 2027: off the break, Pro teams spread over three avenues, "2-1-2, 2-2-1, 1-2-2", never 3 on a side, and losing one "happens about half the time".
// Five on five with only computer players, on every layout. split: teams that broke another way. way: how many a team loses on the way to its first bunkers, with how
// often it's nobody, one, or more. by5: out in the first 5 seconds. Before, it was 1.6 and 2.0. you: with you on the team, a third one on the side you're lined up for.
// Defensive teams pick their own spots, and keep to 2 on a side too. three: teams with a third one there at once, in the first 8 seconds. Before, it was 1 in 14.
// RUNS=40 a layout is enough to compare two versions. 10 swings by about .15.
const RUNS = +(process.env.RUNS ?? 10);
module.exports = [['_Pro', `(()=>{const oldR=Math.random,oldT=takeOver;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};takeOver=e=>e;
opt.mode='match';opt.size=5;opt.recap=false;opt.div=4;opt.marker='electro';const key=boxKey(),was=opt[key],bad=[],n=[0,0,0];let teams=0,way=0,by5=0,split=0,you=0;
const where=p=>{const o=p.ai.open.b;return o===homes[p.side]||o.y>42&&o.y<74?1:o.y<60?2:0};
try{for(let l=0;l<LAYOUTS.length;l++){if(LAYOUTS[l].startBoxes)continue;loadLayout(l);for(let r=0;r<${RUNS};r++){opt[key]=r%5;startMatch();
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
opt.mode='match';opt.size=5;opt.recap=false;opt.div=4;opt.marker='electro';opt.way0='auto';opt.way1='hold';const bad=[],where=b=>{const y=b&&across(b.y);return!b||b===homes[1]||y>42&&y<74?1:y<60?2:0};let teams=0,three=0;
try{for(let l=0;l<LAYOUTS.length;l++){loadLayout(l);for(let r=0;r<${RUNS};r++){startMatch();while(phase!=='live')tick(1/60);let most=0;
  for(let i=0;i<480&&phase==='live';i++){tick(1/60);if(i%15===0){const c=[0,0,0];for(const p of P)if(p.side&&!p.out)c[where(bunkerBy(p,3))]++;most=Math.max(most,c[0],c[2])}}
  teams++;if(most>2)three++}}
 if(three>teams*.03)bad.push('three on a side');return{teams,three,bad}}
finally{Math.random=oldR;takeOver=oldT;[opt.way0,opt.way1]=ways;opt.recap=true;toMenu()}})()`],
// A 1v1 layout has one bunker a side in reach off the break, so nobody can split 2-1-2 there. Still never three on a side, and everyone has somewhere to go
['_Pro on the 1v1 layout', `(()=>{const oldR=Math.random;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
Object.assign(opt,{mode:'match',size:5,recap:false,div:4});const bad=[];let teams=0,sides=0;
try{loadLayout(LAYOUTS.findIndex(l=>l.startBoxes));for(let r=0;r<40;r++){startMatch();const Q=P.filter(p=>p.side),c=[0,0,0];for(const p of Q){const A=p.ai,n=A.node||A.next;if(!n&&A.state!=='lane')bad.push('nowhere to go');const b=n?n.b:A.open&&A.open.b;if(b){const y=across(b.y);c[b===homes[1]||y>42&&y<74?1:y<60?2:0]++}}teams++;if(c[0]>2||c[2]>2)bad.push('three on a side '+c);if(c[0]&&c[2])sides++}
 if(sides<teams*.7)bad.push('not on both sides');return{teams,sides,bad}}finally{Math.random=oldR;opt.recap=true;toMenu()}})()`],
// On a defensive team, you switch your spot in the countdown, as late as the last tenth of a second. Teammates make room right then, and nobody moves on the box after that (Jan 2: they jumped over right before the buzzer)
['_you switch spots', `(()=>{const oldR=Math.random,ways=[opt.way0,opt.way1],key0=opt.spot5;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
opt.mode='match';opt.size=5;opt.recap=false;opt.div=4;opt.way0='hold';opt.way1='auto';const bad=[];let points=0,jumped=0,late=0,next=0,nextLate=0;
try{for(let l=0;l<LAYOUTS.length;l++)for(const before of[5,3,1,.1]){loadLayout(l);opt.spot5=0;startMatch();let n=0;while(phase!=='live'&&n++<2000)tick(1/60);startMatch();
  for(let i=0;i<n-Math.round(before*60)&&phase!=='live';i++)tick(1/60);if(phase==='live')throw Error('too late to switch');pickSpot(4);if(opt.spot5!==4)throw Error('no switch');const at=P.slice(1,5).map(p=>[p.x,p.y]);let moved=false;
  while(phase!=='live'){tick(1/60);P.slice(1,5).forEach((p,j)=>{if(hyp(p.x-at[j][0],p.y-at[j][1])>1)moved=true})}points++;jumped+=moved;if(!SET.has(planKey(0,4,pts)))late++;
  // and the next point is set up for where you stand now
  for(let i=0;i<600&&phase==='live';i++)tick(1/60);if(phase==='live')endPoint(1,'hit');newPoint();next++;if(!SET.has(planKey(0,4,pts)))nextLate++}
 if(jumped)bad.push('jumped');if(late)bad.push('late');return{points,jumped,late,next,nextLate,bad}}
finally{Math.random=oldR;[opt.way0,opt.way1]=ways;opt.spot5=key0;opt.recap=true;toMenu()}})()`]];
