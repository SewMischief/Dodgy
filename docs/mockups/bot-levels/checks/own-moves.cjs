// Your own slides, slide cancels, and dives, by real flicks on the Run stick, and how far each goes. They have to match live. Recorded from live with RECORD=1 (own-moves-live.json).
// Copy to scripts/e2e/play/ and run: node scripts/e2e/play/run.cjs own-moves
const fs=require('fs'),J=__dirname+'/own-moves-live.json',live=process.env.RECORD?null:JSON.parse(fs.readFileSync(J));
module.exports=[['_as far as live',`(()=>{const live=${JSON.stringify(live)},R=stickR;let X=stickHome()[0]-22,Y=H-R-40,now=1e4,mx,my;const o={},bad=[];
const ev=(t,x,y)=>({pointerId:7,clientX:x,clientY:y,timeStamp:now,type:t,preventDefault(){}}),down=()=>{if(runAt)[X,Y]=runAt;mx=X;my=Y;pdown(ev('pointerdown',X,Y))},up=()=>pup(ev('pointerup',mx,my)),wait=n=>{for(let i=0;i<n;i++){now+=1000/60;lt=now;tick(1/60)}},
to=(x,y,ms)=>{const n=Math.max(1,Math.round(ms/16.67)),a=mx,b=my;for(let i=1;i<=n;i++){now+=1000/60;lt=now-8;mx=a+(X+x*R-a)*i/n;my=b+(Y+y*R-b)*i/n;pmove(ev('pointermove',mx,my));tick(1/60)}},p=()=>P[0];
for(const[n,run,x,y,cancel]of[['still, flick right',0,1.4,0],['still, flick left',0,-1.4,0],['still, flick up',0,0,-2.2],['jog, flick right',12,1.4,-1],['sprint, flick right',80,1.4,-1],['sprint, flick left',80,-1.4,-1],['sprint, flick down right',80,1.4,1],['sprint, flick up',80,0,-2.2],['sprint, slide, tap',80,1.4,-1,1]]){
 S.m=S.move=null;S.keys={};opt.size=1;opt.mode='practice';startMatch();while(phase!=='live')tick(1/60);B.length=0;occ.fill(0);const q=p();q.x=30;q.y=60;P[1].x=148;P[1].y=118;P[1].safe=q.safe=1e9;view.yaw=0;
 down();if(run){to(0,-1,150);wait(run)}to(x,y,50);up();let k=0;while(!(q.slide>0||q.dive>0||q.glide>0)&&k++<40)wait(1);const a=[q.x,q.y],was=q.slide>0?'slides':q.dive>0?'dives':'neither';if(cancel){wait(8);down();now+=60;up()}let i=0;while((q.slide>0||q.dive>0||q.glide>0)&&i++<200)wait(1);
 const r=[was,+hyp(q.x-a[0],q.y-a[1]).toFixed(1)];o[n]=r.join(' ')+' ft';if(live&&(live[n][0]!==r[0]||Math.abs(live[n][1]-r[1])>.3))bad.push(n+': '+o[n]+', live '+live[n].join(' '));if(!live)o[n]=r}
 if(bad.length)throw Error(bad.join(' | '));return live?o:'REC'+JSON.stringify(o)})()`]];
