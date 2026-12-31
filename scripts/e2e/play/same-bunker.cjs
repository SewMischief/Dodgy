// Two teammates never go to, or stay in, the same bunker (Goldy, Dec 30). Home is the one exception, off the break, and one of them leaves it pretty soon.
// Shared time is counted from where they really stand, and from where they're headed, on every layout.
const F=s=>`(()=>{const oldH=human,oldR=Math.random;let s=7;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};opt.recap=false;opt.size=5;opt.race=0;opt.mode='match';
const must=(v,s)=>{if(!v)throw Error(s)},r2=v=>+v.toFixed(2),slow=p=>hyp(p.vx,p.vy)<4;
// the bunker closest to the middle of their start box
const homeOf=p=>{const x=p.side?146:4;let o=null,d=1e9;for(const b of B)if(b.type!=='start'&&hyp(b.x-x,b.y-60)<d){d=hyp(b.x-x,b.y-60);o=b}return o};
const to=p=>{const A=p.ai;if(!A||p.out)return null;if(A.state==='lesson'){const d=p.todo[0];return d&&d.k==='run'&&d.n?d.n.b:null}if(A.state!=='move'&&A.state!=='cover')return null;return A.rush?bunkerBy({x:A.path&&A.path.length?A.path[A.path.length-1][0]:p.x,y:A.path&&A.path.length?A.path[A.path.length-1][1]:p.y},3):A.node&&A.node.b};
const watchOne=(o,Z)=>{for(let a=0;a<P.length;a++)for(let c=a+1;c<P.length;c++){const p=P[a],q=P[c],key=a+'-'+c;if(p.side!==q.side||p.out||q.out){delete Z[key];continue}
  const at=p=>{const b=slow(p)&&bunkerBy(p,1.5);return b&&b.type!=='start'?b:null},u=at(p),v=at(q),x=to(p)||u,y=to(q)||v,sit=u&&u===v,go=x&&x===y&&x.type!=='start';
  const h=(sit?u:x)===homeOf(p);if(sit||go){const z=Z[key]=(Z[key]||0)+1/60;if(h){o.home=Math.max(o.home,z)}else{o.secs+=1/60;o.longest=Math.max(o.longest,z);if(z>=1&&z-1/60<1){o.times++;const w=(p.ai?p.ai.state+(p.ai.rush?'R':''):'you')+'+'+(q.ai?q.ai.state+(q.ai.rush?'R':''):'you');o.why[w]=(o.why[w]||0)+1}}}else delete Z[key]}};
const fresh=()=>({pts:0,times:0,secs:0,longest:0,home:0,why:{}}),done=o=>({...o,secs:r2(o.secs),longest:r2(o.longest),home:r2(o.home)});
try{${s}}finally{human=oldH;Math.random=oldR;opt.recap=true;toMenu()}})()`;
module.exports=[
['_the computer players, both teams',F(`const o=fresh();o.ms=0;let n=0;for(let k=0;k<6;k++)for(let r=0;r<10;r++){opt.div=r%5;loadLayout(k);startMatch();const q=mk(0,brain(opt.div,'any'),0,P[0].y);kit(q,MARK.electro);q.eyes=[];P[0]=q;plan(q,null);const Z={};let i=0;while(phase!=='over'&&phase!=='done'&&i++<7200){const t=performance.now();tick(1/60);o.ms+=performance.now()-t;n++;if(phase==='live')watchOne(o,Z)}o.pts++}o.ms=r2(o.ms/n);must(!o.times,'shared '+JSON.stringify(o));must(o.home<9,'home too long '+o.home);return done(o)`)],
// you run for the bunker a teammate has, and stay there, then for another one's
['_you take a teammate’s bunker',F(`const o=fresh();for(let k=0;k<6;k++)for(let r=0;r<6;r++){opt.div=r%5;loadLayout(k);startMatch();const Z={};let way=null,t=0;
 human=p=>{const c={mx:0,my:0,aim:p.a,fire:false,duck:true,lean:0,far:1};if(phase!=='live')return c;if(!way||(t-=1/60)<0){const L=P.filter(q=>q.ai&&!q.side&&!q.out).map(q=>q.ai.node||q.ai.next).filter(Boolean),n=L[Math.random()*L.length|0];if(!n)return c;way=findPath(p.x,p.y,n.x,n.y);t=14}
  const w=way[0];if(w){const d=hyp(w[0]-p.x,w[1]-p.y);if(d<(way.length>1?1.7:.6))way.shift();else{const v=way.length>1?1:clamp(d/5,.16,1);c.mx=(w[0]-p.x)/d*v;c.my=(w[1]-p.y)/d*v}}return c};
 let i=0;while(phase!=='over'&&phase!=='done'&&i++<3600){for(const p of P)if(!p.side)p.safe=9;P.forEach(p=>{if(p.side)p.safe=9});tick(1/60);if(phase==='live')watchOne(o,Z)}o.pts++}must(o.longest<2.5&&o.home<9,'shared '+JSON.stringify(o));return done(o)`)],
// off the break two of them can go home, and one leaves a few seconds later. Later in the point, nobody joins one who's there
['_home off the break',F(`const left=[];for(let k=0;k<6;k++)for(const s of[0,1]){opt.div=2;loadLayout(k);startMatch();while(phase!=='live')tick(1/60);for(const p of P)p.safe=99;const L=P.filter(p=>p.side===s&&p.ai).slice(0,2),b=homeOf(L[0]);must(b&&hyp(b.x-(s?146:4),b.y-60)<25,'home '+layoutName);
 const n=[-1,1].map(e=>coverPos(b,{x:s?12:138,y:60},e)).filter(Boolean);L.forEach((p,i)=>{p.todo=[];p.ai.lane=null;p.ai.next=n[i%n.length];p.ai.state='think';p.ai.stage=0;planT=-1;plan(p,null)});must(!taken(L[0],b)||P.some(q=>q.side===s&&!L.includes(q)&&has(q).includes(b)),'room for two');
 let i=0,both=0;while(i++<900&&!P.some(p=>p.out)){for(const p of P)p.safe=99;tick(1/60);const at=L.filter(p=>p.ai.state==='cover'&&p.ai.node&&p.ai.node.b===b).length;if(at===2)both+=1/60;else if(both)break}must(both>1&&both<6,layoutName+' both home for '+both);left.push(r2(both));
 pointT=30;const q=P.find(q=>q.side===s&&q.ai&&!L.includes(q)),stay=L.find(p=>p.ai.node&&p.ai.node.b===b&&p.ai.state==='cover');must(stay&&taken(q,b),'full later on')}return left`)],
// put there by hand, they stay
['_two put in one bunker stay',F(`loadLayout(0);wasSize=opt.size=5;spots={};openPlace();const b=B.find(b=>b.type==='clover'&&b.x<75),n=[1,-1].map(e=>coverPos(b,{x:138,y:60},e));must(n[0]&&n[1],'spots');play.team[0][0].at=[n[0].x,n[0].y];play.team[0][1].at=[n[1].x,n[1].y];play.team[0].forEach((q,i)=>{if(i>1)q.out=true});startPlay(false);while(phase!=='live')tick(1/60);must(asPut[0].has(b),'known');const m=P.find(p=>!p.side&&p.ai&&!p.gone);
 for(let i=0;i<240;i++){for(const p of P)p.safe=9;tick(1/60);must(m.ai.off==null,'told to leave')}spots={};localStorage.removeItem('dodgy:fps:spots');return 'ok'`)],
// the ready-made plays spread out too
['_ready-made plays',F(`let n=0;for(let k=0;k<6;k++){loadLayout(k);for(const q of READY){const t=fromReady(q).team;for(const s of[0,1]){const L=t[s].filter(p=>!p.out).map(p=>{const r=p.steps.filter(z=>z.k==='run').pop(),a=r?r.to:p.at,b=bunkerBy({x:a[0],y:a[1]});return b&&b.type!=='start'?b:null}).filter(Boolean),d=L.filter((b,i)=>L.indexOf(b)!==i);n++;must(!d.length,layoutName+' '+q[1]+' '+d.map(b=>b.type+' '+b.x+','+b.y))}}}return n`)],
];
