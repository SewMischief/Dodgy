// Goldy, Jan 1: opps shoot the worst paint unless you pick another, and the simpler levels shoot a lot more of it.
// Computer players only, on every layout, your side on its own paint. To look closer: RUNS=240, LEVEL=0 for one level, OP=3 for
// another paint (-1 is what opps shot before), SIZE=3, and SET='{"pour":3}' to try a level's numbers.
const RUNS = +(process.env.RUNS ?? 48), SIZE = +(process.env.SIZE ?? 5), OP = +(process.env.OP ?? 0), SET = process.env.SET ?? '{}';
// Sound is off for the points: tapping the buttons turns it on, and points played this fast pile sounds up until the page runs out of memory.
const F = (div) => `(()=>{const oldR=Math.random,oldHit=hit,was=PAINT[0];let s=11;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
Object.assign(DIVS[${div}],${SET});if(${OP}<0)PAINT[0]=AIPAINT;
Object.assign(opt,{mode:'match',size:${SIZE},recap:false,div:${div},marker:'electro',race:0,sound:false,otype:Math.max(0,${OP})});const shots=[0,0],up=[0,0],hits=[0,0],L=[];let won=0,ms=0,n=0,most=0,air=0;const seen=new WeakSet();
hit=(e,b)=>{hits[1-e.side]++;oldHit(e,b)};
try{for(let k=0;k<${RUNS};k++){loadLayout(k%6);startMatch();const p=P[0];p.ai=brain(level(),Object.keys(STY)[k%4]);plan(p,null);watch=true;while(phase!=='live')tick(1/60);let i=0;const t=performance.now();
 while(phase==='live'&&i<60*240){tick(1/60);i++;for(const p of P)up[p.side]+=!p.out;most=Math.max(most,balls.length);air+=balls.length;for(const b of balls)if(!seen.has(b)){seen.add(b);shots[b.s]++}}
 ms+=performance.now()-t;n+=i;L.push(i/60);const a=alive(0),z=alive(1);won+=a>z?1:a<z?0:.5}
const per=i=>Math.round(shots[i]/(up[i]/3600)),o={'opps, shots a minute each':per(1),'your side':per(0),'opps, balls a hit':Math.round(shots[1]/hits[1]),'your side ':Math.round(shots[0]/hits[0]),'seconds a point':+(L.reduce((a,b)=>a+b)/L.length).toFixed(1),'your side wins':+(won/L.length).toFixed(2),'balls in the air':+(air/n).toFixed(1),most,'ms a step':+(ms/n).toFixed(3)};
const least=[150,190,210][${div}];if(${SET === '{}' && SIZE === 5}&&least&&per(1)<least)throw Error('not enough paint: '+JSON.stringify(o));return o}finally{Math.random=oldR;hit=oldHit;PAINT[0]=was;watch=false;Object.assign(opt,{recap:true,race:6,size:5,sound:true,otype:0});toMenu()}})()`;
const live = `while(phase!=='live')tick(1/60)`;
module.exports = [
// opps start on Rental, your pick and your teammates' paint aren't theirs, and both are remembered
['_whose paint is whose', `(()=>{opt.recap=false;const first=[opt.otype,DEF.otype],o={};opt.size=5;startMatch();${live};for(const v of[0,3]){opt.otype=v;opt.ptype=3-v;const bn=p=>{balls=[];launch(p,0,0,5);return balls[0].bn};o[PAINT[v].n]=[P.filter(p=>p.side).every(p=>bn(p)===PAINT[v].bn),P.filter(p=>!p.side&&p.ai).every(p=>bn(p)===AIPAINT.bn),bn(P[0])===PAINT[3-v].bn]}balls=[];opt.otype=0;opt.ptype=1;toMenu();if(first.join()!=='0,0'||Object.values(o).flat().includes(false))throw Error(JSON.stringify([first,o]));return o})()`],
// one row of four, best on the left like yours, in the menu and in Paused, and the line under it follows
['_the buttons', `(()=>{const o={};const ok=(q,n)=>{const b=[...q.querySelectorAll('button[data-k=otype]')],r=b.map(e=>e.getBoundingClientRect());if(b.map(e=>e.textContent+e.dataset.v).join()!=='Tournament3,Premium2,Field1,Rental0'||new Set(r.map(x=>x.top)).size!==1||r.some(x=>!x.width||x.height<38))throw Error(n+' '+JSON.stringify(r));b[1].click();const t=q.querySelector('[data-n=otype]').textContent,k=JSON.parse(localStorage.getItem('dodgy:fps:settings')).otype;if(t!==PAINT[2].t||k!==2||opt.ptype!==1)throw Error(n+' didn’t take '+t+k);q.querySelector('button[data-k=otype][data-v="0"]').click();o[n]=r.map(x=>Math.round(x.width)).join()};
menu();ok($('menu'),'menu');startMatch();${live};setPause(true);ok($('card'),'paused');toMenu();return o})()`],
...[0, 1, 2, 3, 4].filter((d) => +(process.env.LEVEL ?? d) === d).map((d) => ['_level ' + d, F(d)])];