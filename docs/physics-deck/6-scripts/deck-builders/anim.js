const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const css=fs.readFileSync('deck/project/deck.css','utf8');const id=process.argv[2];
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});
const s=fs.readFileSync(`deck/project/slides/${id}.html`,'utf8');
await p.setContent(`<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Oswald:wght@400..700&family=Inter:wght@400;500;600&display=swap"><style>*{margin:0;padding:0;box-sizing:content-box}body{margin:0}section{width:1920px;height:1080px;box-sizing:border-box;position:relative;overflow:hidden}${css} aside{display:none!important}</style></head><body><div id=h style="display:none">${s}</div></body></html>`,{waitUntil:'networkidle'});
await p.evaluate(()=>{const h=document.getElementById('h');document.body.innerHTML=h.innerHTML;});
const t0=Date.now();let i=0;fs.mkdirSync('/tmp/anim/'+id,{recursive:true});
while(Date.now()-t0<8000){await p.screenshot({path:`/tmp/anim/${id}/f${String(i).padStart(3,'0')}.jpg`,type:'jpeg',quality:70,scale:'css'});i++;}
console.log(i,'frames',(Date.now()-t0)/i,'ms each');await b.close();})();
