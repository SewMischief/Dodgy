// node film.cjs <front|you> <frames after Go> [step]: mockup film of the new start
const fs=require('fs');const { launch } = require('../../../scripts/e2e/play/open.cjs');const {CFG}=require('./cfg.cjs');
const [,,view,after,stepN='1',from='0',to='999']=process.argv,out='/tmp/w/f/'+view;fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await launch();const page=await b.page({viewport:{width:1280,height:720},hasTouch:true});
await page.addInitScript(()=>{const r=requestAnimationFrame;let k=0;window.requestAnimationFrame=f=>k++<1?r(f):0});
await page.open();
if(view==='front')for(const[k,js,len]of[['beep',"tone(880,.09,.12)",.3],['buzzer','buzzer()',2.2]]){const d=await page.evaluate(`(async()=>{const was=ac;ac=new OfflineAudioContext(1,44100*${len},44100);${js};const r=await ac.startRendering();ac=was;return Array.from(r.getChannelData(0))})()`);fs.writeFileSync('/tmp/w/'+k+'.f32',Buffer.from(Float32Array.from(d).buffer))}
await page.evaluate(`(()=>{let sd=7;Math.random=()=>{sd=sd+0x6D2B79F5|0;let t=Math.imul(sd^sd>>>15,1|sd);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};toMenu();loadLayout(0);opt.size=5;opt.mode='match';opt.view3=1;opt.spot5=0;startMatch();while(phase!=='count')tick(1/60);for(let i=0;i<5;i++)draw(1/60,1)})()`);
await page.waitForTimeout(1000);
await page.evaluate(`{${fs.readFileSync(__dirname+'/start.js','utf8')}}`);
console.log(await page.evaluate(`(()=>{globalThis.SOL=solveStart(${JSON.stringify(CFG)});globalThis.US=P.filter(p=>!p.side).sort((a,b)=>a.y-b.y);const you=${view==='you'};
if(!you)P[0].ai=brain(level(),'dorito');
const go=[[24,24],[48,10],[22,40],[50,98],[26,92]];
US.forEach((p,i)=>{const S=SOL[i];p.x=p.x0=S.at[0];p.y=p.y0=S.at[1];p.a=S.yaw;p.burnt=9;p.hd=S.c.hand?1:-1;p.safe=1e9;p.s0=[p.x,p.y];if(p.ai){const A=p.ai;Object.assign(A,{lane:null,led:false,back:false,gun:null,rush:null,off:null,next:null,path:null,node:null,stage:0,stateT:0});p.todo=[];A.next=hideNear(0,...go[i],12);plan(p,null);A.gun=null}});
globalThis.MFRAME=new THREE.Matrix4();let sm=null;
const B=14,cvs=document.createElement('canvas');cvs.width=1280;cvs.height=720;const c2=cvs.getContext('2d');
globalThis.ssShot=(t)=>{ // t: seconds from the start of the 5 second count
 const goT=t-5;draw(1/30,1);const load=ease((t-1.2)/1.6);
 US.forEach((p,i)=>{const f=fig(p),S=SOL[i],w=f.who,br=Math.sin(t*2.3+i*1.3),k=goT<=0?0:ease(goT/.38);f.g.visible=true;if(k>=1)return;if(!(you&&!i))w.far(0);w.out(false);
  if(goT<=0){f.g.position.set(S.at[0],0,S.at[1]);f.g.rotation.set(0,-S.yaw,0);f.g.updateMatrixWorld(true);if(f.sh){const q=.92;f.sh.rotation.z=adiff(S.yaw,.675);f.sh.position.x=Math.cos(.675-S.yaw)*1.25*q;f.sh.position.z=Math.sin(.675-S.yaw)*1.25*q}poseStart(f,S,load,br);return}
  f.g.updateMatrixWorld(true);const bs=w.mesh.skeleton.bones,now=bs.map(b=>b.matrix.clone());poseStart(f,S,1,br);
  const PW=S.world.clone();PW.elements[12]+=p.x-p.s0[0];PW.elements[14]+=p.y-p.s0[1];const R=f.g.matrixWorld.clone().invert().multiply(PW);
  bs.forEach((b,j)=>{const from=R.clone().multiply(b.matrix);b.matrix.copy(between(from,now[j],k))})});
 if(!you){const e=ease((t-.4)/3.2),r=ease(goT/1.6),L=(a,b)=>lerp(a,b,e);cam.clearViewOffset();cam.position.set(L(7.4,18),L(4.4,10.5),L(48.6,45.5));cam.fov=lerp(L(46,31),52,r);cam.near=.05;cam.updateProjectionMatrix();cam.lookAt(L(2.4,2.4)+r*4,L(2.6,2.3)-r,L(57,60)-r*2);cam.updateMatrixWorld()}
 gl.clear();gl.render(scene,cam);c2.drawImage($('c'),0,0,1280,720);
 const n=t<2?'':t<3?'3':t<4?'2':t<5?'1':goT<.9?'Go!':'';if(n){const a=t<5?t%1:goT;c2.globalAlpha=clamp((1-a)*4,0,1);c2.font='800 92px Lexend, sans-serif';c2.textAlign='center';c2.lineJoin='round';c2.lineWidth=14;c2.strokeStyle='#0E2818';c2.fillStyle='#fff';const y=you?170:112;c2.strokeText(n,640,y);c2.fillText(n,640,y);c2.globalAlpha=1}
 return cvs.toDataURL('image/jpeg',.93)};
globalThis.ssRun=(t)=>{if(t<5)return '';if(phase!=='live'){phase='live';phT=0;pointT=0;S.keys.w=you}if(you){view.yaw=-1.05*ease((t-5)/.5)}for(let k=0;k<2;k++){for(const q of P)q.safe=1e9;tick(1/60)}return US.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ')};
return US.map(p=>p.ai&&p.ai.node?[p.ai.node.x.toFixed(0),p.ai.node.y.toFixed(0),p.ai.path&&p.ai.path.length]:'-').join(' | ')})()`));
const N=150+ +after;for(let k=0;k<12;k++)await page.evaluate(`ssShot(${Math.min(5,+from/30)})`);const t0=Date.now();for(let i=+from;i<Math.min(N,+to);i+=1){const t=i/30;const r=i>=150?await page.evaluate(`ssRun(${t})`):'';if(i%+stepN)continue;const d=await page.evaluate(`ssShot(${t})`);fs.writeFileSync(`${out}/${String(i).padStart(4,'0')}.jpg`,Buffer.from(d.split(',')[1],'base64'));if(i>=150&&i%6==0)console.log(t.toFixed(2),r)}
console.log('ms a frame',(Date.now()-t0)/(Math.min(N,+to)-from));await b.close()})().catch(e=>{console.error(e);process.exit(1)});
