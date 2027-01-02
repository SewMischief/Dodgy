// On every iPhone and iPad size, upright and sideways: which buttons are on screen, and that none of them, the Run stick, the Lean
// spots, the score, or the minimap touch each other or run off the edge. With fewer buttons and with all of them, for either hand.
//   node scripts/e2e/play/buttons-fit.cjs [--shots=/some/folder]
const { launch } = require('./open.cjs');
const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
const sizes = [[320, 568], [375, 667], [390, 763], [440, 860], [744, 1133], [1024, 1366]];
let failures = 0;
const check = (ok, m) => {
  if (!ok) failures++;
  if (!ok) console.log('FAIL: ' + m);
};

(async () => {
  const browser = await launch();
  for (const [a, b] of sizes)
    for (const [w, h] of [[a, b], [b, a]]) {
      const page = await browser.page({ viewport: { width: w, height: h }, hasTouch: true });
      await page.addInitScript(() => {
        const raf = requestAnimationFrame;
        let k = 0;
        window.requestAnimationFrame = (f) => (k++ < 1 ? raf(f) : 0);
      });
      await page.open();
      const phone = a < 600;
      check((await page.evaluate('opt.all')) === !phone, `${w} x ${h}: ${phone ? 'an iPhone starts with fewer buttons' : 'an iPad starts with all of them'}`);
      await page.evaluate(`opt.recap=false;startMatch();while(phase!=='live')tick(1/60)`);
      for (const all of [false, true])
        for (const swap of [false, true])
          for (const peek of all ? [true] : [true, false])
            for (const tilting of [false, true]) {
              const what = `${w} x ${h}, ${all ? 'all buttons' : 'fewer buttons'}${swap ? ', left-handed' : ''}${peek ? '' : ', Shoot doesn’t lean out'}${tilting ? ', tilt on' : ''}`;
              const { items, shown, lean, spills } = await page.evaluate(`(()=>{opt.all=${all};opt.swap=${swap};opt.snap=${peek};tilt.on=${tilting};menu();hudTick(1);
                const items=[],shown=[];
                for(const id of['pause','vb','bR','score','mini','bZ','bL','bP','bD','bF']){const e=$(id),r=e.getBoundingClientRect();if(!r.width)continue;shown.push(id);
                  const round=getComputedStyle(e).borderRadius==='50%';items.push(round?{id,x:r.x+r.width/2,y:r.y+r.height/2,r:r.width/2}:{id,l:r.left,t:r.top,rt:r.right,b:r.bottom})}
                const h=stickHome();items.push({id:'Run',x:h[0],y:h[1],r:stickR});
                const lean=!!opt.sideLean;if(lean)leanSpots().forEach((q,i)=>items.push({id:'Lean'+i,l:q.x-q.w/2,t:q.y-q.h/2,rt:q.x+q.w/2,b:q.y+q.h/2}));
                // each line of a round button's words has to stay inside its circle
                const spills=[];for(const id of['bZ','bL','bP','bD','bF']){const e=$(id),r=e.getBoundingClientRect();if(!r.width)continue;const t=document.createRange();t.selectNodeContents(e);
                  for(const q of t.getClientRects()){const x=Math.max(r.x+r.width/2-q.left,q.right-r.x-r.width/2),y=Math.max(r.y+r.height/2-q.top-3,q.bottom-3-r.y-r.height/2);if(Math.hypot(x,y)>r.width/2-3)spills.push(e.textContent)}}
                return{items,shown,lean,spills}})()`);
              check(!spills.length, `${what}: the words don’t fit on ${spills.join(', ')}`);
              const want = ['pause', 'bR', 'score', 'mini', 'bZ', 'bF', ...(all ? ['vb', 'bL', 'bP', 'bD'] : peek ? [] : ['bP'])];
              check(want.sort().join() === shown.sort().join(), `${what}: shows ${shown.join(', ')}`);
              const gap = (p, q) => {
                if (p.r && q.r) return Math.hypot(p.x - q.x, p.y - q.y) - p.r - q.r;
                if (q.r) [p, q] = [q, p];
                if (p.r) return Math.hypot(p.x - Math.min(q.rt, Math.max(q.l, p.x)), p.y - Math.min(q.b, Math.max(q.t, p.y))) - p.r;
                return Math.max(p.l - q.rt, q.l - p.rt, p.t - q.b, q.t - p.b);
              };
              items.forEach((p, i) => {
                const box = p.r ? [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r] : [p.l, p.t, p.rt, p.b];
                check(box[0] >= -1 && box[1] >= -1 && box[2] <= w + 1 && box[3] <= h + 1, `${what}: ${p.id} is off the screen, ${box.map(Math.round)}`);
                // The stick's own lean bars sit on its rim.
                for (const q of items.slice(i + 1)) if (!(['Run', 'Lean0'].includes(p.id) && q.id.startsWith('Lean'))) check(gap(p, q) > -1, `${what}: ${p.id} and ${q.id} overlap by ${Math.round(-gap(p, q))}`);
              });
              // with the other thumb on Shoot, you can slide all the way out toward it before your thumbs touch, 46 px apart (an upright iPhone was too tight)
              const apart = await page.evaluate(`(()=>{const[x,y]=stickHome(),F=$('bF').getBoundingClientRect(),X=F.x+F.width/2,s=X<x?-1:1,at=x+s*(barAt(s)+4),e=u=>({pointerId:9,clientX:u,clientY:y,timeStamp:1,type:'pointermove',preventDefault(){}});
                if(Math.abs(F.y+F.height/2-y)>F.height/2+40)return 99;pdown(e(at));let d=0;while(S.lt.k<1.999&&d<200)pmove(e(at+s*++d));pup(e(at));return(X-at)*s-d})()`);
              check(apart > 45, `${what}: all the way out is ${Math.round(apart)} px from Shoot`);
              if (shots && !tilting && !swap && peek) {
                await page.evaluate('draw(1/60,1)');
                await page.screenshot({ path: `${shots}/fit-${w}x${h}-${all ? 'all' : 'few'}.jpg`, type: 'jpeg', quality: 80 });
              }
            }
      await page.context().close();
    }
  // the second Shoot button, and the curved line above Run, on every width a split iPad gives too
  for (const [w, h] of [...sizes.flatMap(([a, b]) => [[a, b], [b, a]]), [507, 1024], [601, 962], [678, 1024], [694, 1100]]) {
    const page = await browser.page({ viewport: { width: w, height: h }, hasTouch: true });
    await page.open();
    const gap = await page.evaluate(`(()=>{opt.left=true;opt.recap=false;startMatch();while(phase!=='live')tick(1/60);menu();hudTick(1);draw(1/60,1);const r=$('bG').getBoundingClientRect(),[x,y]=stickHome(),t=topBar();let m=1e9;
      for(let a=-.38;a<=.381;a+=.02)m=Math.min(m,Math.hypot(x+Math.sin(a)*t-r.x-r.width/2,y-Math.cos(a)*t-r.y-r.height/2)-r.width/2);return r.width?m-3.5:-99})()`);
    check(gap > 4, `${w} x ${h}: the second Shoot button is ${Math.round(gap)} px from the line above Run`);
    await page.context().close();
  }
  console.log(failures ? `${failures} problems` : `PASS: every button fits on ${sizes.length * 2} screen sizes`);
  await browser.close();
  process.exitCode = failures ? 1 : 0;
})();
