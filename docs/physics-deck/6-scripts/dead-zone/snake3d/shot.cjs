const {chromium}=require('playwright');
(async()=>{const [,,out,w,h,cam,fov,look]=process.argv;
const b=await chromium.launch({args:['--allow-file-access-from-files','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:+w,height:+h}});
p.on('console',m=>{if(!/GL Driver/.test(m.text()))console.log(m.text())}); p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(`file:///tmp/dz/snk/index.html?w=${w}&h=${h}&cam=${cam}&fov=${fov}&look=${look}&${process.argv[8]||""}`);
await p.waitForFunction(()=>window.done,null,{timeout:60000});
await p.screenshot({path:out}); await b.close();})();
