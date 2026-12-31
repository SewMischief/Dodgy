// The computer's players move out and back when they snap shoot, instead of flashing out for a picture or two (Goldy, Dec 30). Every 1/30 of a
// second, which is one picture on a phone, nobody's lean moves more than half a foot, they stay out a moment, and they don't hop from side to side.
module.exports=[0,2,4].map(div=>['_'+['Rec','','D3','','Pro'][div]+' snaps you can see',`(()=>{const oldR=Math.random;let s=11;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};opt.recap=false;
let snaps=0,quick=0,flips=0,most=0;const out=[];
try{for(const size of[1,5])for(let k=0;k<6;k++){toMenu();loadLayout(k);Object.assign(opt,{mode:'match',size,div:${div},race:0});startMatch();while(phase!=='live')tick(1/60);const was=new Map();
 for(let i=0;i<1500&&phase==='live';i++){for(const p of P)p.safe=9;P[0].x=4;tick(1/60);if(i%2)continue;
  for(const p of P){if(!p.ai||p.ai.state!=='cover'){was.delete(p);continue}const e=was.get(p),n={x:p.lx,y:p.ly,tx:p.tx,ty:p.ty,on:hyp(p.lx,p.ly)>.4,t:0};if(e){most=Math.max(most,hyp(n.x-e.x,n.y-e.y));
   if(n.tx*e.tx+n.ty*e.ty<-.1)flips++;if(n.on)n.t=(e.on?e.t:0)+1/30;else if(e.on){snaps++;out.push(e.t);if(e.t<.15)quick++}}was.set(p,n)}}}}
finally{Math.random=oldR;Object.assign(opt,{size:5,div:0,race:6,recap:true});toMenu()}
out.sort((a,b)=>a-b);const r={snaps,mostFeetAPicture:+most.toFixed(2),middleSecondsOut:+out[out.length>>1].toFixed(2),under15Hundredths:quick,sideHops:flips};
if(snaps<100||most>.5||quick>snaps*.03||flips>snaps*.01)throw Error(JSON.stringify(r));return r})()`]);
