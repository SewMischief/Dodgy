// "if he's facing one way, He shouldn't know i'm moving in another direction entirely" (Goldy, Jan 1, 2027). Who notices you, from where,
// and how long it takes the rest of the team to hear about it. Two opps and you in the open, with every bunker lifted out of the way.
const F = (s) => `(()=>{const oldR=Math.random,oldB=B;opt.recap=false;opt.marker='electro';opt.mode='match';opt.size=5;opt.race=0;
const begin=d=>{toMenu();loadLayout(0);opt.div=d;startMatch();while(phase!=='live')tick(1/60);B=[];const me=P[0],[a,b]=P.filter(p=>p.side);for(const p of P)if(p!==me&&p!==a&&p!==b)p.out=true;calling=[];for(const p of[me,a,b]){p.mem=[];p.told=null;p.eyes=[];p.vx=p.vy=0;p.lastFire=-9;p.st=0;p.lx=p.ly=0;if(p.ai){p.ai.state='cover';p.ai.peek=0}}a.x=75;a.y=60;a.a=0;b.x=75;b.y=100;b.a=0;return[me,a,b]};
// how far round from straight ahead you can stand, 30 ft out, and still be seen
const widest=(a,me)=>{let w=0;for(let k=0;k<=180;k++){me.x=a.x+30*Math.cos(k*DEG);me.y=a.y+30*Math.sin(k*DEG);if(canSee(a,me))w=k}return w};
const behind=(a,me,f)=>{me.x=a.x-f;me.y=a.y;return canSee(a,me)};
try{${s}}finally{B=oldB;Math.random=oldR;opt.recap=true;opt.race=6;toMenu()}})()`;
module.exports = [
  ['_they see less to the sides while aiming, and Rec the least', F(`const o={};let last=0;for(const d of[0,1,2,3,4]){const[me,a]=begin(d),free=widest(a,me);a.ai.peek=1;const aim=widest(a,me);o[DIVS[d].n]=[free<=80&&aim<free&&aim>last?'ok':'FAILED',free,aim];last=aim}return o`)],
  ['_sneaking up from behind works until you run or shoot', F(`const o={};for(const d of[0,1,2,3,4]){const[me,a]=begin(d),r=[behind(a,me,10),behind(a,me,4)];me.vx=25;r.push(behind(a,me,10));me.st=1;me.vx=8;r.push(behind(a,me,10));me.st=0;me.vx=0;me.lastFire=T;r.push(behind(a,me,10),behind(a,me,20));o[DIVS[d].n]=[String(r)==='false,true,true,false,true,false'?'ok':'FAILED',String(r)]}return o`)],
  ['_a call takes a moment, and it’s only roughly the spot', F(`const o={};for(const d of[0,1,2,3,4]){let early=0,never=0,off=0,own=0;for(let k=0;k<40;k++){const[me,a,b]=begin(d),t0=T;me.x=105;me.y=60;tell(a,me);if(b.mem[0])early++;T=t0+DIVS[d].tell-.05;hearCalls();if(b.mem[0])early++;T=t0+DIVS[d].tell+.05;hearCalls();const m=b.mem[0];if(!m){never++;continue}off+=hyp(m.x-105,m.y-60);
 // whoever saw you since then keeps what they saw, and a caller who's hit first never gets it out
 b.mem[0]={x:1,y:1,t:T};a.told=null;calling=[];T=t0;tell(a,me);T=t0+9;hearCalls();if(b.mem[0].x!==1)own++;b.mem=[];a.told=null;tell(a,me);a.out=true;T+=9;hearCalls();if(b.mem[0])own++}
 off/=40;o[DIVS[d].n]=[!early&&!never&&!own&&off>1&&off<8?'ok':'FAILED',DIVS[d].tell+' s',off.toFixed(1)+' ft off']}return o`)],
];
