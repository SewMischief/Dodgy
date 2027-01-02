// Every spot with either hand, standing and crouched, on both boxes: does the barrel touch, do the arms and legs reach, and does anyone overlap a neighbor?
const fs=require('fs');const { launch } = require('../../../scripts/e2e/play/open.cjs');const {pose}=require('./cfg.cjs');fs.mkdirSync('/tmp/w',{recursive:true});
(async()=>{const b=await launch();const page=await b.page({viewport:{width:960,height:540},hasTouch:true});
await page.addInitScript(()=>{const r=requestAnimationFrame;let k=0;window.requestAnimationFrame=f=>k++<1?r(f):0});
await page.open();
await page.evaluate(`(()=>{toMenu();loadLayout(0);opt.size=5;opt.mode='match';opt.view3=1;startMatch();while(phase!=='count')tick(1/60);for(let i=0;i<10;i++)draw(1/60,1)})()`);
await page.waitForTimeout(800);
await page.evaluate(`{${fs.readFileSync(__dirname+'/start.js','utf8')}}`);
const all=[];for(const low of[0,1])for(const right of[1,0])for(let s=1;s<6;s++)all.push({s,right:!!right,low:!!low,c:pose(s,!!right,!!low)});
console.log(await page.evaluate(`(()=>{globalThis.nsALL=${JSON.stringify(all)};globalThis.nsLine=side=>P.filter(p=>p.side===side).sort((a,b)=>side?b.y-a.y:a.y-b.y);globalThis.nsPut=(p,S,load=0)=>{const f=fig(p);f.g.visible=true;f.who.far(0);f.who.out(false);f.g.position.set(S.at[0],0,S.at[1]);f.g.rotation.set(0,-S.yaw,0);f.sh.rotation.z=adiff(S.yaw,.675);f.sh.position.x=Math.cos(.675-S.yaw)*1.15;f.sh.position.z=Math.sin(.675-S.yaw)*1.15;return[poseStart(f,S,load,0),f]};
const o=[];for(const side of[0,1]){const sol=solveStart(nsALL.map(a=>a.c),!!side);nsALL.forEach((a,i)=>a['S'+side]=sol[i]);const us=nsLine(side);for(const a of nsALL){const[r,f]=nsPut(us[a.s-1],a['S'+side]);a['v'+side]=vertsOf(f);const solidIn=[...Array(1)].map(()=>!!solid(a['S'+side].at[0],a['S'+side].at[1],1));
 const face=a['v'+side];const inBox=face.filter(v=>v[3]!==15&&Math.abs(v[0]-(side?148.8:1.2))<1.15&&Math.abs(v[2]-60)<3.8&&v[1]<3.8).length;
 o.push((side?'opp ':'us ')+a.s+(a.right?' R':' L')+(a.low?' low':' up ')+' at '+a['S'+side].at.map(n=>n.toFixed(2))+' yaw '+(a['S'+side].yaw*57.3).toFixed(0)+' gap '+a['S'+side].gap.toFixed(3)+' '+r+' in box '+inBox+' lowest '+Math.min(...face.map(v=>v[1])).toFixed(2)+' tall '+Math.max(...face.map(v=>v[1])).toFixed(2)+(solidIn[0]?' SOLID':''))}
 let worst=[];for(const a of nsALL)for(const b of nsALL)if(b.s>a.s&&b.s<a.s+3){const n=clash(a['v'+side],b['v'+side]);if(n)worst.push(a.s+(a.right?'R':'L')+(a.low?'low':'')+'/'+b.s+(b.right?'R':'L')+(b.low?'low':'')+':'+n)}
 o.push('overlaps '+(worst.join(' ')||'none'))}return o.join('\\n')})()`));
await page.evaluate(`document.querySelectorAll('body *').forEach(e=>{if(e.tagName!=='CANVAS'&&!e.querySelector('canvas'))e.style.opacity=0});[...document.querySelectorAll('canvas')].forEach(c=>{if(c!==gl.domElement)c.style.visibility='hidden'})`);
const shot=async(n,side,right,low,at,to,fov)=>{await page.evaluate(`(()=>{const us=nsLine(${side});nsALL.filter(a=>a.right==${right}&&a.low==${low}).forEach(a=>nsPut(us[a.s-1],a.S${side}));const m=q=>${side}?[150-q[0],q[1],120-q[2]]:q;edges=()=>{};for(const[o]of EDGE)o.visible=true;cam.clearViewOffset();cam.position.set(...m([${at}]));cam.fov=${fov};cam.near=.05;cam.updateProjectionMatrix();cam.lookAt(...m([${to}]));cam.updateMatrixWorld();gl.clear();gl.render(scene,cam)})()`);await page.screenshot({path:'/tmp/w/v-'+n+'.jpg',type:'jpeg',quality:94})};
const F=[[10.9,4.7,60],[2.5,2.1,60],66],A=[[7.5,4.6,49],[2.6,2.2,57.5],50];
await shot('0',0,false,false,...F);await shot('1',0,false,false,...A);await shot('2',0,true,true,...F);await shot('3',0,true,true,...A);await shot('4',0,false,true,...F);await shot('5',0,false,true,...A);await shot('6',1,true,false,...F);await shot('7',1,true,false,...A);
await b.close()})();
