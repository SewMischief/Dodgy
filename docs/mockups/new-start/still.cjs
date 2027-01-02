const fs=require('fs');const { launch } = require('../../../scripts/e2e/play/open.cjs');const {CFG}=require('./cfg.cjs');
fs.mkdirSync('/tmp/w',{recursive:true});
(async()=>{const b=await launch();const page=await b.page({viewport:{width:1280,height:720},deviceScaleFactor:+(process.argv[2]||1),hasTouch:true});
await page.addInitScript(()=>{const r=requestAnimationFrame;let k=0;window.requestAnimationFrame=f=>k++<1?r(f):0});
await page.open();
await page.evaluate(`(()=>{toMenu();loadLayout(0);opt.size=5;opt.mode='match';opt.view3=1;startMatch();while(phase!=='count')tick(1/60);for(let i=0;i<40;i++){tick(1/60);draw(1/60,1)}})()`);
await page.waitForTimeout(1000);
await page.evaluate(`{${fs.readFileSync(__dirname+'/start.js','utf8')}}`);
const cl=`(()=>{const q=P.filter(p=>!p.side).sort((a,b)=>a.y-b.y),v=q.map(p=>vertsOf(fig(p)));return v.slice(1).map((b,i)=>clash(v[i],b)).join(' ')+'   box x '+(()=>{const C=new THREE.Box3();layoutG.traverse(o=>{if(o.isMesh){const b=new THREE.Box3().setFromObject(o);if(b.max.x<6)console.log(JSON.stringify(b))}});return 0})()})()`;
const shot=async(n,at,to,fov)=>{await page.evaluate(`(()=>{cam.clearViewOffset();cam.position.set(${at});cam.fov=${fov};cam.near=.05;cam.updateProjectionMatrix();cam.lookAt(${to});cam.updateMatrixWorld();gl.clear();gl.render(scene,cam)})()`);await page.screenshot({path:'/tmp/w/'+n+'.jpg',type:'jpeg',quality:94})};
const CAMS=[['front',[10.9,4.7,60],[2.5,2.3,60],66],['side',[7.5,4.6,49],[2.6,2.6,57.5],50],['top',[3.5,17,60],[3.4,0,60],50]];
await page.evaluate(`document.querySelectorAll('body *').forEach(e=>{if(e.tagName!=='CANVAS'&&!e.querySelector('canvas'))e.style.opacity=0});[...document.querySelectorAll('canvas')].forEach(c=>{if(c!==gl.domElement)c.style.visibility='hidden'})`);
console.log('now, clash between neighbours:',await page.evaluate(cl));
for(const[n,...r]of CAMS)await shot('a-'+n,...r);
console.log(await page.evaluate(`(()=>{globalThis.SOL=solveStart(${JSON.stringify(CFG)});return P.filter(p=>!p.side).sort((a,b)=>a.y-b.y).map((p,i)=>{const f=fig(p),S=SOL[i];f.g.visible=true;f.who.far(0);f.who.out(false);f.g.position.set(S.at[0],0,S.at[1]);f.g.rotation.y=-S.yaw;if(f.sh)f.sh.rotation.z=0;const r=poseStart(f,S,0,0);const v=vertsOf(f);return (i+1)+' at '+S.at.map(n=>n.toFixed(2))+' yaw '+(S.yaw*57.3).toFixed(0)+' gap '+S.gap.toFixed(3)+' '+r+' z '+Math.min(...v.map(q=>q[2])).toFixed(1)+' to '+Math.max(...v.map(q=>q[2])).toFixed(1)}).join('\\n')})()`));
console.log('ends')
;console.log('new clash:',await page.evaluate(cl));
for(const[n,...r]of CAMS)await shot('b-'+n,...r);
await b.close()})();
