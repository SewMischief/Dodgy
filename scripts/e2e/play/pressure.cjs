// "pro needs to shoot more off the break, and more just at a player's bunker. Seems like i can just run by everyone still." (Goldy, Jan 1)
// You sprint to a bunker off the break, then work up the field, bunker to bunker. At each one you pop out to shoot, then tuck in. You can't be hit for
// good, so every run counts. "At you" is paint within 6 ft of where you're running, or within 3 ft of the bunker you're behind. "Quiet" is the seconds with none.
// "They should probably shoot more in a 1v1 or 3v3." (Goldy, Jan 1)
// RUNS=12 for a closer look, LEVEL=3 for another level, SET='{"team":2}' to try a level's numbers, SIZE=3 for one size.
const RUNS = +(process.env.RUNS ?? 4), SET = process.env.SET ?? '{}';
// the least they shoot: off the break and in all, a minute each, and balls a second at your bunker and at you on the move
const LEAST = { 1: [340, 360, 4.5, 3.5], 3: [280, 300, 5, 5], 5: [200, 220, 5, 5] };
const F = (div, SIZE) => `(()=>{const oldR=Math.random,oldH=human,oldHit=hit;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const was={...DIVS[${div}]};Object.assign(DIVS[${div}],${SET});
Object.assign(opt,{mode:'match',size:${SIZE},recap:false,div:${div},marker:'electro',race:0,otype:0,sound:false});
const brk={n:0,hit:0,balls:0,sec:0},run={n:0,hit:0,balls:0,sec:0,seen:0},camp={sec:0,balls:0,quiet:0,hit:0,secs:0},team={shots:0,up:0,shots5:0,up5:0};
try{for(let k=0;k<6;k++){loadLayout(k);for(const y of[16,45,75,104])for(let r=0;r<${RUNS};r++){
 startMatch();while(phase!=='live')tick(1/60);const me=P[0],seen=new WeakSet(),m={x:138,y:60};let b=null,path=null,left=0,got=0,inv=0,out=false,ot=0,won=false;
 const next=()=>{const X=me.x;let best=null,bs=1e9;for(const c of B){if(c.type==='start'||c===b||c.x<X+(b?12:25)||c.x>X+(b?34:45)||c.x>132)continue;const n=coverPos(c,m,1)||coverPos(c,m,-1);if(!n)continue;const v=Math.abs(c.y-y)+Math.random()*12;if(v<bs){bs=v;best=n}}if(!best)return false;path=findPath(me.x,me.y,best.x,best.y);if(!path)return false;const first=!b;b=best.b;leg=first?brk:run;leg.n++;got=0;return true};
 let leg=brk;if(!next())continue;
 hit=(q,z)=>{if(q===me){if(path){if(!got)leg.hit++;got=1}else if(inv<=0){camp.hit++;inv=1}}else oldHit(q,z)};
 human=p=>{if(path){while(path[0]&&hyp(path[0][0]-p.x,path[0][1]-p.y)<(path.length>1?1.7:.8))path.shift();if(!path[0]){path=null;left=6;out=false;ot=.6}}
  if(path){const w=path[0],d=hyp(w[0]-p.x,w[1]-p.y)||1;view.yaw=0;return{mx:(w[0]-p.x)/d,my:(w[1]-p.y)/d,aim:null,fire:false,duck:true,lean:0,far:1}}
  if((ot-=1/60)<=0){out=!out;ot=out?.7:1.5}const o=foes(p).sort((a,c)=>hyp(a.x-p.x,a.y-p.y)-hyp(c.x-p.x,c.y-p.y))[0];if(o)view.yaw=Math.atan2(o.y-p.y,o.x-p.x);return{mx:0,my:0,aim:view.yaw,fire:out&&left>.5,duck:true,lean:0,far:1}};
 let sec=0,n=0;
 for(let i=0;i<60*60&&phase==='live';i++){me.hop=200;me.safe=0;inv-=1/60;tick(1/60);if(phase!=='live')break;
  for(const q of P)if(q.side&&!q.out){team.up++;if(pointT<6)team.up5++}
  for(const z of balls)if(z.s&&!seen.has(z)){seen.add(z);team.shots++;if(pointT<6)team.shots5++;const a=P[z.o],tx=path?me.x+me.vx*.35:b.x,ty=path?me.y+me.vy*.35:b.y,dx=tx-z.ox,dy=ty-z.oy,v=hyp(z.vx,z.vy),al=(dx*z.vx+dy*z.vy)/v,off=Math.abs(dx*z.vy-dy*z.vx)/v;if(al>0&&off<(path?6:b.r+3)){if(path)leg.balls++;else{camp.balls++;n++}}}
  if(path)leg.sec+=1/60;else{camp.sec+=1/60;if((sec+=1/60)>=1){sec=0;camp.secs++;if(!n)camp.quiet++;n=0}}
  if(path&&leg===run&&P.some(q=>q.side&&!q.out&&q.eyes[0]))run.seen+=1/60;
  if(!path&&(left-=1/60)<=0&&!next())break}}}
 const f=(a,b)=>+(a/Math.max(1,b)).toFixed(2);const o={'break hit':f(brk.hit,brk.n),'break balls/s at you':f(brk.balls,brk.sec),'move up hit':f(run.hit,run.n),moves:run.n,'move balls/s':f(run.balls,run.sec),'move seen':f(run.seen,run.sec),'bunker balls/s':f(camp.balls,camp.sec),'bunker quiet secs':f(camp.quiet,camp.secs),'hits a minute at bunker':f(camp.hit*60,camp.sec),'opp shots/min first 6s':Math.round(team.shots5/team.up5*3600),'opp shots/min':Math.round(team.shots/team.up*3600)};
 if(${div === 4 && SET === '{}'}&&[o['opp shots/min first 6s'],o['opp shots/min'],o['bunker balls/s'],o['move balls/s']].some((v,i)=>v<${JSON.stringify(LEAST[SIZE])}[i]))throw Error('not enough paint: '+JSON.stringify(o));return o}
finally{human=oldH;hit=oldHit;Math.random=oldR;Object.assign(DIVS[${div}],was);Object.assign(opt,{recap:true,size:5,race:6,sound:true});toMenu()}})()`;
// The extra paint is for Match and Practice. With 1v1 or 3v3 left picked there, the Breakout drill's five opps on Pro shoot as they did: about 180 a minute each, and 300 when it got in.
const DRILL = (SIZE) => `(()=>{const oldR=Math.random,oldH=human;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const was={mode:opt.mode,dk:opt.dk,bopp:opt.bopp,size:opt.size,div:opt.div,recap:opt.recap,race:opt.race,sound:opt.sound,otype:opt.otype,marker:opt.marker};let shots=0,up=0,runs=0;
try{toMenu();Object.assign(opt,{mode:'drill',dk:'break',bopp:true,size:${SIZE},div:4,recap:false,race:0,sound:false,otype:0,marker:'electro'});
 for(let k=0;k<6;k++){loadLayout(k);for(const y of[16,45,75,104])for(let r=0;r<3;r++){startMatch();for(let i=0;i<1200&&phase!=='live';i++)tick(1/60);const me=P[0],seen=new WeakSet();runs++;
  human=p=>{const d=hyp(36-p.x,y-p.y)||1;view.yaw=0;return{mx:(36-p.x)/d,my:(y-p.y)/d,aim:null,fire:false,duck:true,lean:0,far:1}};
  for(let i=0;i<150&&phase==='live';i++){me.hop=200;tick(1/60);for(const q of P)if(q.side&&!q.out)up++;for(const z of balls)if(z.s&&!seen.has(z)){seen.add(z);shots++}}human=oldH}}
 const each=Math.round(shots/up*3600),o={runs,opps:P.length-1,'opp shots/min':each};if(!(each>60&&each<230))throw Error('the drill changed: '+JSON.stringify(o));return o}
finally{human=oldH;Math.random=oldR;toMenu();Object.assign(opt,was)}})()`;
module.exports = [1, 3, 5].filter((n) => +(process.env.SIZE ?? n) === n).map((n) => ['_' + n + ' on ' + n, F(+(process.env.LEVEL ?? 4), n)]).concat(process.env.SIZE || process.env.LEVEL ? [] : [1, 3].map((n) => ['_Breakout drill with ' + n + 'v' + n + ' left picked', DRILL(n)]));
