// Pro and Semi-pro. "Pro points are way too quick." "Real life they're usually 45sec" (Goldy, Dec 31). Computer players only, 5 on 5, on every layout.
// Points swing a lot, from 5 seconds to over a minute and a half, so it's the average that's held, and only loosely. 72 points could miss by luck alone (57.7 s, when 440 averaged 49.8). RUNS=240 for a closer look.
const RUNS = +(process.env.RUNS ?? 140), SIZE = +(process.env.SIZE ?? 5);
const F = (LEVEL) => `(()=>{const oldR=Math.random;let s=5;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
opt.mode='match';opt.size=${SIZE};opt.recap=false;opt.div=${LEVEL};opt.marker='electro';opt.race=0;const L=[];let won=0,ms=0,n=0;
try{for(let k=0;k<${RUNS};k++){loadLayout(k%6);startMatch();const p=P[0];p.ai=brain(level(),Object.keys(STY)[k%4]);plan(p,null);watch=true;while(phase!=='live')tick(1/60);let i=0;const t=performance.now();while(phase==='live'&&i<60*240){tick(1/60);i++}ms+=performance.now()-t;n+=i;L.push(i/60);won+=score[0]}
L.sort((a,b)=>a-b);const at=f=>+L[Math.floor(f*(L.length-1))].toFixed(1),avg=L.reduce((a,b)=>a+b)/L.length,o={average:+avg.toFixed(1),middle:at(.5),'1 in 10 under':at(.1),'1 in 10 over':at(.9),'under 15 s':+(L.filter(t=>t<15).length/L.length).toFixed(2),won:+(won/L.length).toFixed(2)};
if(${LEVEL > 2 && SIZE === 5}&&(avg<33||avg>57))throw Error('off: '+JSON.stringify(o));o.msPerTick=+(ms/n).toFixed(3);return o}finally{Math.random=oldR;watch=false;opt.recap=true;opt.race=6;opt.size=5;toMenu()}})()`;
// LEVEL=2 is a level that isn't held, only to look at
module.exports = [2, 3, 4].filter((d) => (process.env.LEVEL ? +process.env.LEVEL === d : d > 2)).map((d) => ['_how long a point lasts on level ' + d, F(d)]);
