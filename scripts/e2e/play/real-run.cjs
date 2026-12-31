// Goldy's timed run to the snake at World Cup 2026 (Dec 29): 34.8 ft to Gateway, a 13.4 ft dive to where the two snake beams join,
// and 32.3 ft of crawl, here in a straight line. The dive and crawl take 5.11 s together, off Goldy's stopwatch. The sprint, about
// 2.0 s, and the dive, about 0.45 s, are estimates. Your quicker first steps (Dec 30) get there in about 1.88 s. Goldy then asked for 2 more feet of belly slide (Dec 30), which saves 0.18 s of crawling, so 4.93 s now. Also: running and shooting covers 80% of the ground a sprint does, for you and
// for the computer players. Set OLD=1 to print without the check.
const F=s=>`(()=>{opt.size=1;opt.mode='practice';startMatch();while(phase!=='live')tick(1/60);B.length=0;occ.fill(0);
const put=w=>{const p=P[w];p.x=5;p.y=60;p.vx=p.vy=p.a=0;p.low=p.prone=p.auto=p.stay=false;p.dive=p.slide=p.glide=0;p.st=0;p.hop=200;p.cd=0;if(p.ai)p.ai.sp=1;return p};const C={mx:1,my:0,aim:0,go:0,lean:0,duck:false,fire:false,dive:false,slide:null};${s}})()`;
module.exports=[['_run',F(`const p=put(0),at=[34.8,48.2,80.5],hit=[],log=[];let t=0,dived=false;while(hit.length<3&&t<15){const dive=!dived&&p.x-5>=at[0];if(dive)dived=true;step(p,{...C,dive},1/60);t+=1/60;log.push(+(p.x-5).toFixed(2));while(hit.length<3&&p.x-5>=at[hit.length])hit.push(+t.toFixed(2))}
const o={toGateway:hit[0],dive:+(hit[1]-hit[0]).toFixed(2),crawl:+(hit[2]-hit[1]).toFixed(2),diveAndCrawl:+(hit[2]-hit[0]).toFixed(2)};
if(!${!!process.env.OLD}&&(Math.abs(o.toGateway-2)>.15||Math.abs(o.dive-.45)>.12||Math.abs(o.diveAndCrawl-4.93)>.12))throw Error('off the real run '+JSON.stringify(o));return ${process.env.LOG?'{...o,log}':'o'}`)],
['_run and shoot',F(`const o={};for(const w of[0,1]){const far=fire=>{const p=put(w),r=[];for(let i=1;i<=240;i++){step(p,{...C,fire},1/60);if(i%60===0)r.push(p.x-5)}return r},a=far(false),b=far(true);o[w?'opp':'you']=b.map((x,i)=>+(x/a[i]).toFixed(3))}
if(!${!!process.env.OLD}&&Object.values(o).flat().some(x=>Math.abs(x-.8)>.01))throw Error('not 80% '+JSON.stringify(o));return{shareOfTheSprintAfter1234s:o}`)],
// A tap or two as you land gets you up, but only once the skid is done, so diving over and over never beats sprinting.
['_dive, tap, tap',F(`const time=(gap,n)=>{const p=put(0);let t=0,left=-1;while(p.x-5<100&&t<20){const free=!(p.dive>0||p.glide>0),dive=!!gap&&free&&!p.low&&hyp(p.vx,p.vy)>=15;if(dive)left=gap;step(p,{...C,dive},1/60);t+=1/60;if(left>0&&--left<n&&left>=0)crouch()}return+t.toFixed(2)};
const sprint=time(0),o={sprint};for(let g=20;g<40;g++)o[g]=time(g,2);const best=Math.min(...Object.entries(o).filter(([k])=>k!=='sprint').map(([,v])=>v));
const p=put(0);p.vx=25;step(p,{...C,dive:true},1/60);for(let i=0;i<23;i++)step(p,{...C,mx:0},1/60);crouch();for(let i=0;i<30;i++)step(p,{...C,mx:0},1/60);const one=[p.st,p.low,p.prone];
if(!${!!process.env.OLD}&&(best<sprint||one.join()!=='1,true,false'))throw Error('diving beats sprinting '+JSON.stringify({sprint,best,one}));return{sprint,best,oneTapEndsCrouched:one}`)]];
