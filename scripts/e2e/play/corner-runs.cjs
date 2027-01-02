// Goldy, Dec 30: opps shooting at someone who runs and guns to a corner off the break, with a big area to hit them in, get them about 5%
// of the time on Rec and 50% on Pro. "if they're sprinting, halve that."
// You run from the box to every corner bunker on every layout, 5 on 5. Every run counts. shotAt is how many had an opp who sees you put
// paint within 10 degrees of where you're going, and the last number is the share of those that got hit. RUNS=6 is about
// 200 runs a way at each level. For a closer look: RUNS=30, and LEVEL=4 for one level.
// SHORT=1 is the bunkers near the box instead, and SIZE=3 or 1 is fewer players: only to look at, nothing is checked.
const SHORT = !!process.env.SHORT, SIZE = +(process.env.SIZE ?? 5), RUNS = +(process.env.RUNS ?? 6);
// The numbers were set with the paint opps shot until Jan 1, so that's what this uses. OP=0 is Rental, what they start on now, and OP=1 to 3 are the
// others: only to look at. Pro was set again on Rental, once they shot more (pressure.cjs).
const PICK = process.env.OP;
const WANT = [0.05, 0.16, 0.275, 0.39, 0.5];
// Rec's half is .025, but stray paint alone hits about 5% of sprinters (1,224 runs, the same before and after Pro changed), so .05 is the least that's asked.
const F = (div, OP = +(PICK ?? (div === 4 ? 0 : -1))) => `(()=>{const oldR=Math.random,oldH=human,oldHit=hit;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
opt.mode='match';opt.size=${SIZE};opt.recap=false;opt.div=${div};opt.marker='electro';const was=PAINT[0];if(${OP}<0)PAINT[0]=AIPAINT;opt.otype=Math.max(0,${OP});const o={},bad=[],want=${WANT[div]};
try{for(const gun of[true,false]){let runs=0,shotAt=0,hits=0,all=0;
 for(let k=0;k<6;k++){loadLayout(k);for(const b of B.filter(b=>b.type!=='start'&&(${SHORT}?b.x<30&&Math.abs(b.y-60)<32:b.x>12&&b.x<52&&(b.y<24||b.y>96))))for(let r=0;r<${RUNS};r++){
  startMatch();while(phase!=='live')tick(1/60);const me=P[0],e=b.y<60?1:-1,m={x:138,y:60},to=coverPos(b,m,e)||coverPos(b,m,-e),path=to&&findPath(me.x,me.y,to.x,to.y);if(!path)break;let got=false,there=false,at=false;const old=new Set();
  hit=(q,z)=>{if(q===me)got=true;else oldHit(q,z)};
  human=p=>{while(path[0]&&hyp(path[0][0]-p.x,path[0][1]-p.y)<(path.length>1?1.7:1))path.shift();const w=path[0]||[p.x,p.y],d=hyp(w[0]-p.x,w[1]-p.y)||1;there=!path[0];view.yaw=0;return{mx:(w[0]-p.x)/d,my:(w[1]-p.y)/d,aim:gun?0:null,fire:gun&&!there,duck:true,lean:0,far:1}};
  for(let i=0;i<420&&!there&&!got&&phase==='live';i++){me.hop=200;tick(1/60);for(const z of balls)if(!old.has(z)){old.add(z);const dx=me.x-z.ox,dy=me.y-z.oy,f=flight(hyp(dx,dy));if(z.s&&P[z.o].eyes[0]&&hyp(me.vx,me.vy)>12&&Math.abs(adiff(Math.atan2(z.vy,z.vx),Math.atan2(dy+me.vy*f,dx+me.vx*f)))<10*DEG)at=true}}
  runs++;if(at){shotAt++;hits+=got}all+=got}}
 const n=gun?'running and gunning':'sprinting',v=all/runs,w=gun?want:Math.max(.05,want/2);o[n]={runs,shotAt,hit:+v.toFixed(3),want:w,'hit, of those shot at':+(hits/shotAt).toFixed(3)};
 // three standard errors for this many runs, and a little more for the last bit of tuning
 if(${!SHORT && SIZE === 5 && PICK === undefined}&&Math.abs(v-w)>3*Math.sqrt(w*(1-w)/runs)+.02)bad.push(n)}
 if(bad.length)throw Error('off: '+bad+' '+JSON.stringify(o));return o}finally{human=oldH;hit=oldHit;Math.random=oldR;PAINT[0]=was;opt.otype=0;opt.recap=true;opt.size=5;toMenu()}})()`;
module.exports = [0, 1, 2, 3, 4].filter((d) => +(process.env.LEVEL ?? d) === d).map((d) => ['_level ' + d, F(d)]);
