const {chromium}=require('playwright');
(async()=>{const [,,out,w,h,cam,fov,look]=process.argv;
const b=await chromium.launch({args:['--allow-file-access-from-files','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:+w,height:+h}});
p.on('console',m=>console.log(m.text())); p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(`file:///tmp/dz/scene3d1.html?look=${process.argv[7]||'75,0,68'}&w=${w}&h=${h}&cam=${cam}&fov=${fov}`);
await p.waitForFunction(()=>window.done,null,{timeout:60000});
await p.screenshot({path:out}); await b.close();})();
