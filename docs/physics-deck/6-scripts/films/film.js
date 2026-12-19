// Films a deck film page to mp4 (60 fps). Serve this folder first: python3 -m http.server 8765 --bind 127.0.0.1
// Usage: node film.js <dir> <width> <height> <out.mp4>   or   node film.js <dir> <w> <h> <still-%t.jpg> still:<t1,t2>
const {chromium}=require('playwright');const {spawn}=require('child_process');
const [,,dir,w,h,out,mode]=process.argv; // mode: 'still:<t1,t2>' or film
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:+w,height:+h}});
await p.goto(`http://127.0.0.1:8765/${dir}/index.html`);await p.waitForFunction('window.READY===true',null,{timeout:60000});
await p.evaluate('document.fonts.ready');
const dur=await p.evaluate('window.DUR');
const grab=async t=>{const u=await p.evaluate(t=>{window.render(t);return document.getElementById('c').toDataURL('image/jpeg',0.95)},t);return Buffer.from(u.split(',')[1],'base64')};
if(mode&&mode.startsWith('still:')){const fs=require('fs');for(const t of mode.slice(6).split(',')){fs.writeFileSync(out.replace('%t',t),await grab(+t))}}
else{const n=Math.round(dur*60);const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','60','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','slow','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',out],{stdio:['pipe','inherit','inherit']});
for(let i=0;i<n;i++){const buf=await grab(i/60);if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r))}ff.stdin.end();await new Promise(r=>ff.on('close',r));console.log(dir,'frames',n,'dur',dur)}
await b.close()})();
