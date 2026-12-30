// Goldy's rules for diving and sliding (Dec 29): a slide ends on a knee, and a tap or a fresh push stands you up to sprint. A dive stays flat and only crawls.
// You can dive over a snake beam, and nothing else.
const F=s=>`(()=>{const R=stickR;let X=R+40,Y=H-R-40,now=1e4,mx,my;const bad=[],o={},ok=(n,v,why)=>{o[n]=why??v;if(!v)bad.push(n)};
const ev=(t,x,y)=>({pointerId:7,clientX:x,clientY:y,timeStamp:now,type:t,preventDefault(){}}),down=()=>{if(runAt)[X,Y]=runAt;mx=X;my=Y;pdown(ev('pointerdown',X,Y))},up=()=>pup(ev('pointerup',mx,my)),wait=n=>{for(let i=0;i<n;i++){now+=1000/60;lt=now;tick(1/60)}},
to=(x,y,ms)=>{const n=Math.max(1,Math.round(ms/16.67)),a=mx,b=my;for(let i=1;i<=n;i++){now+=1000/60;lt=now-8;mx=a+(X+x*R-a)*i/n;my=b+(Y+y*R-b)*i/n;pmove(ev('pointermove',mx,my));tick(1/60)}};
const p=()=>P[0],sp=()=>hyp(p().vx,p().vy),go=()=>{S.m=S.move=null;S.keys={};opt.size=1;opt.mode='practice';startMatch();while(phase!=='live')tick(1/60);B.length=0;occ.fill(0);const q=p();q.x=30;q.y=60;P[1].x=148;P[1].y=118;P[1].safe=q.safe=1e9;view.yaw=0},
slide=()=>{go();down();to(0,-1,150);wait(80);to(1.4,-1,50);wait(1);return p().slide>0};${s};o.bad=bad;return o})()`;
module.exports=[
['_after a slide',F(`ok('slides',slide());wait(80);ok('ends on a knee',p().low&&!p().prone&&p().st===1&&sp()<.5);
to(-.2,-1,200);wait(60);ok('keep pushing: crouch height',p().st===1&&sp()<9.5,sp().toFixed(1)+' ft/s');
to(0,0,120);wait(5);to(0,-1,120);wait(150);ok('stick reset: sprints',p().st===0&&sp()>25,sp().toFixed(1)+' ft/s');up();
slide();wait(80);up();wait(20);down();to(0,-1,150);wait(150);ok('lift and push: sprints',p().st===0&&sp()>25,sp().toFixed(1)+' ft/s');up();
slide();wait(80);up();wait(20);down();to(0,-.5,150);wait(60);ok('lift and push gently: still low',p().st===1);up();
slide();wait(80);up();now+=400;down();now+=80;up();wait(20);ok('tap stands',p().st===0);
slide();wait(8);up();wait(3);down();now+=80;up();down();to(0,-1,60);let t=0,slow=99;while(sp()<25&&t<300){wait(1);t++;slow=Math.min(slow,sp())}ok('tap during the slide: stands without stopping',p().st===0&&slow>6,'never under '+slow.toFixed(1)+' ft/s, 25 in '+(t/60).toFixed(2)+' s');up();`)],
['_after a slide, with the Run stick moved',F(`const was=BT;opt.size=1;opt.mode='practice';startMatch();BT={...BT,up:{run:[.6,.4]},side:{run:[.6,.4]}};placeBtns();ok('the stick moved',!!runAt&&runAt[0]>W*.45,runAt&&runAt.map(Math.round));
slide();wait(80);ok('ends on a knee',p().st===1&&sp()<.5);to(0,0,120);wait(5);to(0,-1,120);wait(150);ok('stick reset: sprints',p().st===0&&sp()>25,sp().toFixed(1)+' ft/s');up();
slide();wait(80);up();wait(20);down();to(0,-1,150);wait(150);ok('lift and push: sprints',p().st===0&&sp()>25,sp().toFixed(1)+' ft/s');up();ok('still moved',!!runAt);BT=was;placeBtns()`)],
['_after a dive',F(`go();down();to(0,-1,150);wait(80);to(0,1.2,60);wait(1);ok('dives',p().dive>0);wait(60);ok('stays flat',p().prone&&p().st===2);up();wait(20);down();to(0,-1,120);wait(200);ok('only crawls',p().prone&&p().st===2&&sp()<8&&sp()>5,sp().toFixed(1)+' ft/s');up();`)],
['_over a snake beam',F(`const run=(type,gap,rot,hand)=>{go();B.push(place(type,60,60,rot,false));for(let i=0;i<occ.length;i++)occ[i]=1;const q=p(),b=B[0],edge=60-Math.min(...b.p.map(v=>v[0]));q.x=60-edge-gap;q.vx=27;q.a=0;let through=false;const c={mx:1,my:0,aim:0,lean:0,duck:false,go:0,slide:null,dive:true};let top=0;for(let i=0;i<90;i++){step(q,i?{...c,mx:0,dive:false}:c,1/60);top=Math.max(top,q.ez);through=through||!!pip(b.p,q.x,q.y)}const inside=pip(b.p,q.x,q.y)||near(b.p,q.x,q.y)[0]<RAD;return{through,past:q.x>60+edge,inside,x:+(q.x-60).toFixed(1),flat:q.prone&&q.st===2}};
for(const g of[1.2,2,4,6,8.5]){const v=run('snake',g,90);ok('beam from '+g+' ft',v.through&&v.past&&!v.inside&&v.flat,v.x+' ft past the middle')}
{const v=run('snake',12,90);ok('beam from 12 ft: lands short',!v.past&&!v.inside)}{const v=run('snake',3,0);ok('down its length: stops',!v.past&&!v.inside)}
for(const t of Object.keys(KINDS_))if(t!=='snake'&&t!=='start'){const v=run(t,2,90);ok(t+': not over it',!v.through&&!v.inside)}`).replace('KINDS_',"[...new Set(LAYOUTS.flatMap(l=>l.bunkers.map(b=>b.type)))].reduce((o,k)=>(o[k]=1,o),{})")]];
