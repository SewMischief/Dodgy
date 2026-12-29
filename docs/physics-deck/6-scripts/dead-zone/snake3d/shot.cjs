const {chromium}=require('playwright');(async()=>{const [,,out,q]=process.argv;const u=new URLSearchParams(q);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:+(u.get('w')||1664),height:+(u.get('h')||620)}});
p.on('console',m=>{const t=m.text();if(/PROJ|prone|muzzle|rror/.test(t))console.log(t)});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:5199/snk.html?'+q);await p.waitForFunction(()=>window.done,null,{timeout:90000});await p.screenshot({path:out});await b.close()})();
