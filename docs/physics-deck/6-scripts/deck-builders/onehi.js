const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const css=fs.readFileSync('deck/project/deck.css','utf8');const ids=process.argv.slice(2);
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:2});
for(const id of ids){const s=fs.readFileSync(`deck/project/slides/${id}.html`,'utf8');
await p.setContent(`<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Oswald:wght@400..700&family=Inter:wght@400;500;600&display=swap"><style>*{margin:0;padding:0;box-sizing:content-box}body{margin:0}section{width:1920px;height:1080px;box-sizing:border-box;position:relative;overflow:hidden}${css} *{animation:none!important} aside{display:none!important}</style></head><body>${s}</body></html>`,{waitUntil:'networkidle'});
await p.evaluate(()=>document.querySelectorAll('svg').forEach(s=>{if(s.querySelector('animate,animateMotion')){s.pauseAnimations();s.setCurrentTime(2.8);}}));
await p.screenshot({path:`/tmp/pvhi/prev-${id}.png`});}await b.close();})();
