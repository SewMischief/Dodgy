// "Make D3 shoot lots of paint, but miss by a little a lot. A little too accurate right now." (Goldy, Dec 31)
// Computer players only, 5 on 5: how fast each one shoots, how many balls it takes to hit someone, and how many go by within 4 feet.
// LEVEL=1 or 3 is a level next to it, only to look at. RUNS=120 for a closer look.
const RUNS = +(process.env.RUNS ?? 36), LEVEL = +(process.env.LEVEL ?? 2);
module.exports = [['_paint on level ' + LEVEL, `(()=>{const oldR=Math.random,oldHit=hit;let s=3;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
opt.mode='match';opt.size=5;opt.recap=false;opt.div=${LEVEL};opt.marker='electro';opt.race=0;let shots=0,hits=0,near=0,up=0,live=0;const past=new Map();
hit=(e,b)=>{hits++;past.delete(b);oldHit(e,b)};
try{for(let k=0;k<${RUNS};k++){loadLayout(k%6);startMatch();const p=P[0];p.ai=brain(level(),Object.keys(STY)[k%4]);plan(p,null);watch=true;while(phase!=='live')tick(1/60);past.clear();
 for(let i=0;phase==='live'&&i<60*240;i++){tick(1/60);live++;for(const p of P)up+=!p.out;
  for(const b of balls){let c=past.get(b);if(c==null){c=99;shots++}const v=hyp(b.vx,b.vy);for(const q of P)if(q.side!==b.s&&!q.out){const dx=px(q)-b.x,dy=py(q)-b.y;if(b.z<8&&Math.abs(dx*b.vx+dy*b.vy)/v<5)c=Math.min(c,Math.abs(dx*b.vy-dy*b.vx)/v)}past.set(b,c)}
  for(const[b,c]of past)if(!balls.includes(b)){near+=c<4;past.delete(b)}}}
const o={'shots a second, each':+(shots/(up/60)).toFixed(2),'shots a hit':+(shots/hits).toFixed(0),'near misses a hit':+(near/hits).toFixed(1),'seconds a point':+(live/60/${RUNS}).toFixed(1)};
if(${LEVEL === 2}&&(shots/(up/60)<2.8||shots/hits<85||near/hits<13))throw Error('off: '+JSON.stringify(o));return o}finally{Math.random=oldR;hit=oldHit;watch=false;opt.recap=true;opt.race=6;opt.size=5;toMenu()}})()`]];
