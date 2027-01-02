// Your own view from each of the five spots, first person and third person, and whether you can sprint straight out of it.
const fs=require('fs');const { launch } = require('../../../scripts/e2e/play/open.cjs');const {pose}=require('./cfg.cjs');fs.mkdirSync('/tmp/w',{recursive:true});
(async()=>{const b=await launch();const page=await b.page({viewport:{width:844,height:390},hasTouch:true});
await page.addInitScript(()=>{const r=requestAnimationFrame;let k=0;window.requestAnimationFrame=f=>k++<1?r(f):0});
await page.open();await page.evaluate(`(()=>{toMenu();loadLayout(0);opt.size=5;opt.mode='match'})()`);
const C=[1,2,3,4,5].map(s=>pose(s,s<4,false));let first=true;
for(const v3 of[0,1])for(let s=0;s<5;s++){
 await page.evaluate(`(()=>{opt.view3=${v3};opt.spot5=${s};startMatch();while(phase!=='count')tick(1/60);while(phT<.7)tick(1/60)})()`);
 if(first){await page.evaluate('draw(1/60,1)');await page.waitForTimeout(800);await page.evaluate(`{${fs.readFileSync(__dirname+'/start.js','utf8')}}`);await page.evaluate(`globalThis.nsS=solveStart(${JSON.stringify(C)});0`);first=false}
 const low=await page.evaluate(`(()=>{const us=P.filter(p=>!p.side).sort((a,b)=>a.y-b.y);us.forEach((p,i)=>{p.x=p.x0=nsS[i].at[0];p.y=p.y0=nsS[i].at[1]});S.hd=P[0].hd=${s<3?1:-1};view.yaw=0;view.pitch=0;for(let i=0;i<30;i++)draw(1/30,1);us.forEach((p,i)=>{const f=fig(p),q=nsS[i],seen=f.g.visible;if(p===P[0]&&!seen)return;f.g.position.set(q.at[0],0,q.at[1]);f.g.rotation.set(0,-q.yaw,0);poseStart(f,q,1,0)});return 'eye '+cam.position.toArray().map(n=>n.toFixed(2))})()`);
 await page.evaluate('gl.clear();gl.render(scene,cam);if(!opt.view3){gl.clearDepth();gl.render(handS,handC)}0');
 await page.screenshot({path:`/tmp/w/p${v3}${s}.jpg`,type:'jpeg',quality:92});
 if(!v3)console.log('spot',s+1,low,await page.evaluate(`(()=>{const o=[];for(const a of[0,-.8,.8]){const me=P[0];startMatch();while(phase!=='live')tick(1/60);const p=P[0],q=nsS[${s}];p.x=p.x0=q.at[0];p.y=p.y0=q.at[1];view.yaw=a;S.keys.w=true;for(let i=0;i<48;i++){for(const e of P)e.safe=9;tick(1/60)}S.keys.w=false;o.push('yaw '+a+': '+hyp(p.x-q.at[0],p.y-q.at[1]).toFixed(1)+' ft in .8 s')}return o.join(', ')})()`))}
console.log('from today\'s spot 1:',await page.evaluate(`(()=>{opt.spot5=0;startMatch();while(phase!=='live')tick(1/60);const p=P[0],x=p.x,y=p.y;view.yaw=0;S.keys.w=true;for(let i=0;i<48;i++){for(const e of P)e.safe=9;tick(1/60)}S.keys.w=false;return hyp(p.x-x,p.y-y).toFixed(1)+', crouch height '+(p.st=1,p.rest=1,topOf(p)).toFixed(2)})()`));
await b.close()})();
