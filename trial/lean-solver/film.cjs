// node trial/lean-solver/film.cjs [out folder] : draws the lean, the game's (a) and the solver's (b), 30 pictures a second, and prints the joints' angles.
// [AC] Trial only. It opens Play the way scripts/e2e/play does.
const {join}=require('path'),fs=require('fs'),root=join(__dirname,'../..'),{launch}=require(join(root,'scripts/e2e/play/open.cjs')),out=process.argv[2]||'/tmp/lean-solver';
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const src=fs.readFileSync(join(root,'node_modules/three/examples/jsm/animation/CCDIKSolver.js'),'utf8').replace(/import \{([\s\S]*?)\} from 'three';/,'const {$1}=THREE;').replace(/export \{[^}]*\};?/,'globalThis.CCDIKSolver=CCDIKSolver;');
(async()=>{const s=await launch(),p=await s.page({viewport:{width:960,height:540}});p.on('pageerror',e=>console.log(e.message));await p.open();await p.evaluate(src);await p.evaluate(fs.readFileSync(join(__dirname,'lean.js'),'utf8'));
const M=2.6,ez=k=>k*k*(3-2*k),keys=[[0,0],[.4,0],[.75,M],[1.5,M],[1.9,0],[2.2,0],[2.55,-M],[3.3,-M],[3.7,0],[4,0]];const at=t=>{for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const[a,b]=[keys[i-1],keys[i]];return a[1]+(b[1]-a[1])*ez((t-a[0])/(b[0]-a[0]))}return 0};
await p.evaluate('for(let i=0;i<60;i++){live(0,0)}for(let i=0;i<60;i++)limited(0,1/60)');const tags=[];const view="478,540,[77.5,3.7,60],[60,2.8,60],28";
for(let i=0;i<=240;i++){const l=at(i/60),go=i%2===0;const r=await p.evaluate(`[(live(${l},0),${go?`shot(${view})`:0}),limited(${l},1/60),${go?`shot(${view})`:0}]`);if(go){const n=String(tags.length).padStart(4,'0');fs.writeFileSync(`${out}/a${n}.jpg`,Buffer.from(r[0].split(',')[1],'base64'));fs.writeFileSync(`${out}/b${n}.jpg`,Buffer.from(r[2].split(',')[1],'base64'));tags.push('x');if(i%30===0)console.log(l.toFixed(1),JSON.stringify(r[1]))}}
console.log('ms per solve',await p.evaluate('cost[0]/cost[1]'));await s.close()})()
