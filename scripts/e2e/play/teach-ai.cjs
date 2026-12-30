// Teach the AI: both teams run the picked breakouts, as often as they say, in the drawn order, shoot from there inside the drawn fans, and do their own thing without any.
const {teach}=require('../../../src/play/lessons.ts');
const S=(beat,x,y,shots,path)=>({beat,x,y,...(shots&&{shots}),...(path&&{path})}),still=(tx,ty,fan)=>({a:1,b:1,tx,ty,still:true,...(fan&&{fan})}),on=(a,b,tx,ty)=>({a,b,tx,ty});
const mk5=(ai,slots,o={})=>({id:'x',layoutId:'l',name:'x',ai,slots:slots.map((steps,i)=>({label:'P'+i,steps})),updatedAt:1,...o});
// 1 shoots on the run to the far corner and bumps on; 3 goes home; 5 to the snake corner and on to the clover
const A=mk5(2,[[S(1,22,20,[on(.1,.9,118,30),still(118,34)])],[S(1,8.5,35,[still(125,45)])],[S(1,8,60,[still(130,60)])],[S(1,8.5,83,[still(128,84)])],[S(1,21,99,[on(0,.7,104,88),still(116,100,40)]),S(2,50,104,[still(118,84)],[21,99,50,104])]],{own:false});
const F=s=>`(async()=>{const must=(v,s)=>{if(!v)throw Error(s)},A=${JSON.stringify(teach([A]))};loadLayout(0);${s}})()`;
module.exports=[
['_both teams run it',F(`const play1=N=>{const c={led:[0,0],made:[0,0],bump:[0,0],onRun:0,runners:0,peeks:0,at:0,shots:0,inside:0,secs:0,ms:0,ticks:0};for(let n=0;n<N;n++){opt.size=5;opt.mode='match';startMatch();const L=P.filter(p=>p.ai&&p.todo&&(p.todo.length||p.ai.state==='lesson'));for(const s of[0,1])if(L.some(p=>p.side===s))c.led[s]++;
  const X=p=>p.side?150-p.x:p.x,five=L.filter(p=>p.todo.some(d=>d.beat===2)),one=L.filter(p=>p.todo[0]&&p.todo[0].shots&&p.todo[0].shots[0]&&p.todo[0].shots[0].a<.2&&p.todo[0].shots[0].a>0);c.runners+=one.length;const shot=new Set(),got=new Set();let i=0;const t0=performance.now();
  while(phase!=='over'&&phase!=='done'&&i++<3600){const was=new Map(P.filter(p=>p.ai).map(p=>[p,[p.ai.peek,p.hop]]));tick(1/60);c.ticks++;if(phase!=='live')continue;
   for(const p of one)if(p.ai&&p.ai.state==='lesson'&&p.ai.path&&p.hop<was.get(p)?.[1])shot.add(p);
   for(const p of five)if(!p.out&&p.ai){if(hyp(X(p)-21,p.y-99)<7)got.add(p.i+'a');if(hyp(X(p)-50,p.y-104)<8&&got.has(p.i+'a'))got.add(p.i+'b')}
   for(const p of P)if(p.ai&&!p.out&&p.ai.state==='cover'&&p.ai.node){const w=was.get(p);if(!w)continue;const l=linesHere(p,'shoot');if(!l.length)continue;if(w[0]<=0&&p.ai.peek>0&&!(p.ai.sup>0)){c.peeks++;if(p.ai.at)c.at++}
    if(p.hop<w[1]&&!p.ai.at)c.all=(c.all||0)+1;if(p.hop<w[1]&&p.ai.at){c.shots++;c.all=(c.all||0)+1;const a=l.map(l=>Math.abs(adiff(p.a,Math.atan2(l.to[1]-p.y,l.to[0]-p.x)))/DEG-l.fan/2);if(Math.min(...a)<6)c.inside++}}}
  c.ms+=performance.now()-t0;c.onRun+=shot.size;for(const g of got)c[g.endsWith('a')?'made':'bump'][P[+g.slice(0,-1)].side]++;c.secs+=matchT}c.secs=Math.round(c.secs/N);c.ms=+(c.ms/c.ticks).toFixed(3);toMenu();return c};
 delete TAUGHT[layoutKey];const none=play1(24);TAUGHT[layoutKey]=A;const r=play1(48),n=48;
 must(!none.led[0]&&!none.led[1]&&!none.at,'none '+JSON.stringify(none));for(const s of[0,1])must(r.led[s]/n>.52&&r.led[s]/n<.95,'as often as it says '+JSON.stringify(r));
 must(r.onRun/r.runners>.7,'shoots on the run '+JSON.stringify(r));must(r.made[1]/r.led[1]>.5,'gets there '+JSON.stringify(r));must(r.bump[0]+r.bump[1]>4,'bumps on '+JSON.stringify(r));
 must(r.at/r.peeks>.5,'peeks '+JSON.stringify(r));must(r.inside/r.shots>.85,'in the fan '+JSON.stringify(r));return{none,r}`)],
['_waits for the others',F(`TAUGHT[layoutKey]=A;let ok=0,n=0;for(let k=0;k<12;k++){opt.size=5;opt.mode='match';startMatch();readTaught();P.forEach(p=>{p.todo=[]});const led=startLessons(true);for(const p of led)for(const d of p.todo)must(d.k!=='run'||d.path.length,'a way to go');const p=[...led].find(p=>p.side&&p.todo.some(d=>d.beat===2)),q=[...led].find(q=>q.side&&q!==p&&q.todo.length);must(p&&q,'both');p.todo=p.todo.filter(d=>d.beat===2);must(!canGo(p),'not yet');for(const m of led)if(m!==p)m.todo=[];must(canGo(p),'now');n++}toMenu();return n`)],
['_shot twice on the way',F(`TAUGHT[layoutKey]=A;opt.size=5;opt.mode='match';startMatch();for(const p of P)p.burnt=2;startLessons(true);const H=P.filter(p=>p.side&&p.ai.back);must(H.length===3,'God, Dallas, and home '+H.length);must(H.every(p=>p.ai.state==='move'),'they just sprint');toMenu()`)],
['_watch a point',F(`TAUGHT[layoutKey]=A;$('plans').click();must(!document.querySelector('#pl [data-p=teach]'),'not on its own');play={...fromReady(['break','Your breakouts',[],[]]),teach:true};startPlay(true);must(P.length===10&&P.every(p=>p.ai),'everyone is a computer player');must(P.filter(p=>p.todo&&(p.todo.length||p.ai.state==='lesson')).length>=9,'all of them have a part');let i=0;while(phase!=='done'&&i++<20000)tick(1/60);must(phase==='done','ends');must(/Change the breakouts/.test($('card').textContent),'and can be changed');toMenu();delete TAUGHT[layoutKey]`)],
];
