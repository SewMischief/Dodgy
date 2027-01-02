// "Make D3 shoot lots of paint, but miss by a little a lot. A little too accurate right now." (Goldy, Dec 31)
// Computer players only, 5 on 5: how fast each one shoots, how many balls it takes to hit someone, and how many go by within 4 feet.
// LEVEL=1 or 3 is a level next to it, only to look at. RUNS=120 for a closer look.
const RUNS = +(process.env.RUNS ?? 72), LEVEL = +(process.env.LEVEL ?? 2);
module.exports = [['_paint on level ' + LEVEL, `(()=>{const oldR=Math.random,oldHit=hit;let s=3;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
opt.mode='match';opt.size=5;opt.recap=false;opt.div=${LEVEL};opt.marker='electro';opt.race=0;let shots=0,hits=0,near=0,up=0,live=0;const past=new Map();
hit=(e,b)=>{hits++;past.delete(b);oldHit(e,b)};
try{for(let k=0;k<${RUNS};k++){loadLayout(k%6);startMatch();const p=P[0];p.ai=brain(level(),Object.keys(STY)[k%4]);plan(p,null);watch=true;while(phase!=='live')tick(1/60);past.clear();
 for(let i=0;phase==='live'&&i<60*240;i++){tick(1/60);live++;for(const p of P)up+=!p.out;
  for(const b of balls){let c=past.get(b);if(c==null){c=99;shots++}const v=hyp(b.vx,b.vy);for(const q of P)if(q.side!==b.s&&!q.out){const dx=px(q)-b.x,dy=py(q)-b.y;if(b.z<8&&Math.abs(dx*b.vx+dy*b.vy)/v<5)c=Math.min(c,Math.abs(dx*b.vy-dy*b.vx)/v)}past.set(b,c)}
  for(const[b,c]of past)if(!balls.includes(b)){near+=c<4;past.delete(b)}}}
const o={'shots a second, each':+(shots/(up/60)).toFixed(2),'shots a hit':+(shots/hits).toFixed(0),'near misses a hit':+(near/hits).toFixed(1),'seconds a point':+(live/60/${RUNS}).toFixed(1)};
if(${LEVEL === 2}&&(shots/(up/60)<2.8||shots/hits<85||near/hits<10.5))throw Error('off: '+JSON.stringify(o));return o}finally{Math.random=oldR;hit=oldHit;watch=false;opt.recap=true;opt.race=6;opt.size=5;toMenu()}})()`],
// and you still can't stand in the open: one of them, no bunkers, you standing still
['_standing in the open', `(()=>{const oldR=Math.random,oldHuman=human,oldHit=hit;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const o={};
try{human=p=>({mx:0,my:0,aim:p.a,fire:false,duck:false,lean:0});Object.assign(opt,{mode:'match',size:1,recap:false,race:0,div:2});
for(const far of[8,15,30,60]){const L=[];for(let r=0;r<20;r++){toMenu();loadLayout(0);startMatch();while(phase!=='live')tick(1/60);B=[];occ.fill(0);const me=P[0],e=P.find(p=>p.side);let got=false,i=0;hit=q=>{if(q===me)got=true};pointT=9;
 while(!got&&i++<600){Object.assign(me,{x:40,y:60,vx:0,vy:0,out:false});Object.assign(e,{x:40+far,y:60,vx:0,vy:0,hop:200,out:false});tick(1/60)}L.push(i/60)}L.sort((a,b)=>a-b);o[far+' ft']=+L[10].toFixed(1);if(L[10]>2)throw Error('they hardly hit you at '+far+' ft: '+L[10])}return o}
finally{human=oldHuman;hit=oldHit;Math.random=oldR;opt.size=5;opt.recap=true;opt.race=6;toMenu()}})()`],
// and the levels stay in order: a Rookie team against a D3 team, both with the same paint, how often Rookie wins. 36 matches swung 8 points either way on luck alone, so it's 144 of 3 on 3 and 5 on 5. N=4 is four times as many
['_Rookie against D3', `(()=>{const oldR=Math.random,was=PAINT[0];PAINT[0]=AIPAINT;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const o={};
try{Object.assign(opt,{mode:'match',recap:false,race:0,marker:'electro',div:2});for(const size of[1,3,5]){let won=0;const n=(size===1?72:144)*${+(process.env.N ?? 1)};for(let r=0;r<n;r++){opt.size=size;toMenu();loadLayout(r%6);startMatch();const q=mk(0,brain(1,'any'),0,P[0].y);kit(q,MARK.electro);q.eyes=[];P[0]=q;plan(q,null);for(const p of P)if(!p.side&&p!==q)Object.assign(p.ai,DIVS[1]);
 for(let i=0;phase!=='over'&&phase!=='done'&&i<10800;i++)tick(1/60);won+=alive(0)>alive(1)?1:alive(0)<alive(1)?0:.5}o[size+' on '+size]=+(won/n).toFixed(2);if(won/n>.5)throw Error('Rookie beats D3: '+JSON.stringify(o))}return o}
finally{Math.random=oldR;PAINT[0]=was;opt.size=5;opt.recap=true;opt.race=6;toMenu()}})()`]];
