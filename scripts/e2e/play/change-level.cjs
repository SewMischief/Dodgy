// The opponent's level changes from the logo's menu while you play, and starts on the next point (Goldy, Dec 29).
const until=`const until=(f,n=60000)=>{for(let k=0;k<n&&!f();k++)tick(1/60);return f()};const pick=n=>{setPause(true);$('card').querySelector('[data-k=div][data-v="'+n+'"]').click();const on=$('card').querySelector('[data-k=div][aria-pressed=true]').textContent;setPause(false);return on};const reacts=()=>[...new Set(P.filter(p=>p.ai).map(p=>p.ai.react))].map(r=>DIVS.find(d=>d.react===r).n).join();`;
const check=(name,code)=>['_'+name,`(()=>{${until}opt.recap=false;const got=(()=>{${code}})(),bad=Object.keys(got).filter(k=>got[k]!==true);return bad.length?'FAIL: '+bad.join('; ')+' '+JSON.stringify(got):'PASS'})()`];
module.exports=[
check('a new level waits for the next point, and is remembered',`opt.mode='match';opt.race=6;opt.size=5;opt.div=2;menu();startMatch();until(()=>phase==='live');for(const p of P)p.safe=99;
 const on=pick(4),now=reacts(),kept=JSON.parse(localStorage.getItem('dodgy:fps:settings')).div;tick(1/60);const still=reacts();endPoint(0,'hit');until(()=>phase==='live');
 return{on:on==='Pro',thisPoint:now==='D3'&&still==='D3',nextPoint:reacts()==='Pro',kept:kept===4,score:score.join()==='1,0'}`),
check('the end card and Game stats name every level played, not one only picked',`endPoint(0,'hit');until(()=>phase==='live');pick(0);score=[6,0];endPoint(0,'hit');until(()=>phase==='done');
 const end=$('cardIn').innerText;openStats(glog);const all=$('cardIn').innerText;SV.pt=0;statsCard();const one=$('cardIn').innerText;
 return{end:/against D3 and Pro\\b/.test(end)&&!/Rec\\b/.test(end),all:/against D3 and Pro\\./.test(all),one:/against D3\\./.test(one),points:glog.points.map(p=>p.level).join()==='D3,Pro,Pro'}`),
check('the next match is named for its own level',`startMatch([5,5]);until(()=>phase==='live');endPoint(0,'hit');until(()=>phase==='done');return{end:/against Rec\\b/.test($('cardIn').innerText),log:glog.level==='Rec'}`),
check('in practice, a player changes as they come back in, and stays harmless',`opt.mode='practice';opt.stayOut=false;opt.div=1;startMatch();until(()=>phase==='live');pick(3);const was=reacts(),e=P.find(p=>p.side);e.out=true;e.outT=T;e.resp=.1;until(()=>!e.out,60);
 return{was:was==='Rookie',back:DIVS[3].react===e.ai.react,all:DIVS.every(d=>Object.keys(d).every(k=>e.ai[k]===DIVS[3][k])),others:P.find(p=>p.side&&p!==e).ai.react===DIVS[1].react,harmless:e.ai.passive===true}`),
check('the breakout drill has it only when opps shoot',`opt.mode='drill';opt.dk='break';opt.bopp=false;startMatch();until(()=>phase==='live');setPause(true);const off=!$('card').querySelector('[data-k=div]');setPause(false);opt.bopp=true;startMatch();until(()=>phase==='live');setPause(true);const on=!!$('card').querySelector('[data-k=div]');setPause(false);return{off,on}`),
check('a play uses the new level when it starts over',`opt.mode='match';opt.div=0;const q=fromReady(READY[4]);q.own=null;play=q;startPlay(false);until(()=>phase==='live');pick(4);const was=reacts();setPause(true);$('card').querySelector('[data-a=rerun]').click();return{was:was==='Rec',now:reacts()==='Pro'}`),
['paused',`(()=>{${until}toMenu();opt.mode='match';opt.race=6;opt.size=5;opt.div=2;menu();startMatch([2,1]);until(()=>phase==='live');for(let i=0;i<50;i++){P[0].safe=9;tick(1/60)}pick(4);setPause(true);draw(0,1)})()`],
];
