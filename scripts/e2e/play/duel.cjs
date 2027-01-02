// The 1v1 layout, whose start boxes are moved in (src/lib/startBoxes.ts): everyone starts at them, a point is won at them, the ready-made plays and bots stay on the small layout,
// one on one nobody stands at an open box to shoot, and the next layout's boxes are back at the ends.
const F = (s) => `(()=>{const must=(ok,w)=>{if(!ok)throw Error(w)},roll=Math.random;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const was={...opt},on=()=>loadLayout(LAYOUTS.findIndex(l=>l.startBoxes)),
live=()=>{while(phase!=='live')tick(1/60)},boxes=()=>B.filter(b=>b.type==='start').map(b=>+b.x.toFixed(2));
try{toMenu();Object.assign(opt,{size:1,mode:'match',recap:false,div:2,tall:72,spot1:2,spot5:2});${s}}finally{Math.random=roll;Object.assign(opt,was);toMenu()}})()`;
module.exports = [
  ['duel', F(`on();must(boxes().join()==='36.35,113.65','boxes '+boxes());startMatch();const at=P.map(p=>[+p.x.toFixed(2),p.y,p.box]);must(at.join()==='38.68,60,true,111.32,60,true','spots '+at.join(' '));return{at}`)],
  ['_five a side, and back to a normal layout', F(`on();opt.size=5;startMatch();must(P.every(p=>p.box&&p.spot!=null),'someone is off the box');loadLayout(0);must(boxes().join()==='1.35,148.65','boxes '+boxes());startMatch();must(P.every(p=>p.box&&(p.side?p.x>145:p.x<5)),'not at the ends')`)],
  ['_hitting their box wins it', F(`on();for(const s of[0,1]){startMatch();live();for(const p of P){p.safe=99;if(p.ai)p.ai.passive=true}const p=P[s],foe=P[1-s];foe.x=foe.x0=75;foe.y=foe.y0=100;p.x=p.x0=s?40:110;p.y=p.y0=60;tick(1/60);must(phase==='over'&&lastOut==='box'&&score[s]===1,'side '+s+' '+phase+' '+lastOut)}`)],
  ['_ready-made plays stay on it', F(`on();const bad=[];for(const q of READY){const r=fromReady(q);r.team.forEach((t,s)=>t.forEach((p,j)=>{if(p.out)return;for(const[x,y]of[p.at,...p.steps.filter(z=>z.to).map(z=>z.to)])if(x<34||x>116||y<35||y>85)bad.push(q[1]+' '+s+j+' '+[x,y])}))}must(!bad.length,bad.join(' | '))`)],
  ['_one on one, everyone runs off the box', F(`on();for(let g=0;g<40;g++){startMatch();P[0].ai=brain(2,'any');plan(P[0],null);must(P.every(p=>p.ai.state!=='lane'),'stands at the box');let far=0;for(let i=0;i<60*60&&phase!=='over';i++){tick(1/60);for(const p of P)if(!p.out)far=Math.max(far,Math.abs(p.y-60))}must(far<25,'off the layout: '+far)}`)],
];
