// Game stats: a match is written down as it's played, shown after it, and saved only when asked, apart from everything else.
const until=`const until=(f,n=60000)=>{for(let k=0;k<n&&!f();k++)tick(1/60);return f()};`;
const tap=`const tap=s=>document.querySelector('#card [data-g="'+s+'"]').click();`;
module.exports=[
['_a 5v5 match is written down, and you hide and shoot',`(()=>{${until}opt.mode='match';opt.race=6;opt.size=5;opt.recap=false;opt.div=2;loadLayout(0);menu();const was=Object.keys(localStorage).sort().join();startMatch([4,4]);
 P[0].ai=brain(2,'snake');until(()=>{if(phase==='live'&&!P[0].ai)P[0].ai=brain(2,'snake');return phase==='done'});
 const p=glog.points[0],all=glog.points.flatMap(q=>q.players);return{phase,points:glog.points.length,players:p.players.length,paths:all.every(q=>q.path.length>=2),stays:all.reduce((n,q)=>n+q.stays.length,0),outs:all.filter(q=>q.out).length,hits:glog.points.flatMap(q=>q.shots).filter(q=>q.hit).length,shots:glog.points.flatMap(q=>q.shots).reduce((n,q)=>n+q.n,0),KB:Math.round(JSON.stringify(glog).length/1024),notSavedYet:was===Object.keys(localStorage).filter(k=>k!=='dodgy:fps:record').sort().join()||localStorage.getItem('dodgy:fps:stats')===null}})()`],
['end-card',`(()=>{draw(0,1);return $('cardIn').querySelector('.gs1').innerText})()`],
['all-points',`(()=>{${tap}tap('open');return $('cardIn').innerText.split('\\n').slice(0,3)})()`],
['one-point',`(()=>{${tap}tap('p+');const busy=glog.points[0].players.reduce((m,q,i,L)=>i&&q.stays.length>L[m].stays.length?i:m,1);while(SV.who!==busy)tap('w+');return $('cardIn').querySelector('.gsd').innerText})()`],
['shots-at-you',`(()=>{${tap}while(SV.who)tap('w-');tap('shots');return $('cardIn').querySelector('.gsd').innerText})()`],
['_save, then open it from the menu',`(()=>{${tap}tap('save');const done=$('cardIn').querySelector('.go').textContent;tap('back');const line=$('cardIn').querySelector('.gs1').innerText;toMenu();return{done,line,keys:Object.keys(localStorage).sort(),btn:$('statsb').textContent}})()`],
['saved-list',`(()=>{$('statsb').click();return $('cardIn').innerText.split('\\n')})()`],
['_opens the same after its field is gone, and deletes',`(()=>{${tap}loadLayout(1);tap('see');const t=$('cardIn').querySelectorAll('.gsl li').length;tap('del');const left=loadGames().length;tap('shut');return{rows:t,left,shut:$('card').hidden,btn:!!$('statsb')}})()`],
['_drills, practice, and plays write nothing down',`(()=>{${until}const L=[];opt.mode='practice';startMatch();until(()=>phase==='live');L.push(!!plog);opt.mode='drill';startMatch();until(()=>phase==='live');L.push(!!plog);opt.mode='match';play=fromReady(READY[0]);startPlay(true);until(()=>phase==='live');L.push(!!plog);toMenu();return L})()`],
['_what it costs',`(()=>{${until}const time=on=>{startMatch();for(const p of P)if(!p.ai)p.ai=brain(2,'snake');until(()=>phase==='live');if(!on)plog=null;let ms=0,n=0;while(phase==='live'&&n<900){const t=performance.now();tick(1/60);ms+=performance.now()-t;n++}return ms/n};const off=[],on=[];for(let i=0;i<6;i++){off.push(time(0));on.push(time(1))}toMenu();const m=a=>+(a.sort((x,y)=>x-y)[a.length>>1]).toFixed(3);return{msPerStepOff:m(off),msPerStepOn:m(on)}})()`],
];
