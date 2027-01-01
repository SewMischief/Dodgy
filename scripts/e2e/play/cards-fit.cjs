// The game's cards (Goldy, Dec 25): their last buttons are always in view, on every size, and a tap on the layout's name opens a list.
//   node scripts/e2e/play/cards-fit.cjs [--shots=/some/folder]
const { launch } = require('./open.cjs');
const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const times = JSON.stringify([1, 2, 3, 4, 5, 6].map((i) => ({ id: 't' + i, at: i, secs: 2 + i / 3, to: 'Can (top, 40 ft)', route: [4, 60, 20, 40] })));
const CARDS = {
  'breakout times': `localStorage.setItem('dodgy:drills:'+layoutKey,${JSON.stringify(times)});opt.mode='drill';opt.dk='break';menu();$('timesb').click()`,
  'the end of a match': `$('card').hidden=true;opt.recap=false;opt.mode='match';opt.size=5;opt.div=2;menu();startMatch([4,4]);for(let k=0;k<60000&&phase!=='done';k++){if(phase==='live'&&!P[0].ai)P[0].ai=brain(2,'snake');tick(1/60)}`,
  'game stats': `document.querySelector('[data-g=open]').click()`,
  'saved game stats': `document.querySelector('[data-g=save]').click();saveGames(Array.from({length:10},(_,i)=>({...glog,id:'g'+i})));toMenu();$('statsb').click()`,
  Settings: `$('card').hidden=true;startMatch();for(let k=0;k<3000&&phase!=='live';k++)tick(1/60);setPause(true);document.querySelector('#nav [data-a=settings]').click()`,
};

(async () => {
  const browser = await launch();
  await Promise.all([[320, 568], [375, 667], [667, 375], [734, 343], [1194, 715]].map(async ([width, height]) => {
    const page = await browser.page({ viewport: { width, height }, hasTouch: true });
    const game = await page.openInApp((s) => ({ ...s, phone: width < 1000, fields: Array.from({ length: 12 }, (_, i) => ({ id: 'f' + i, name: 'Field ' + (i + 1), bunkers: [{ id: 'a', typeId: 'dorito', x: 50, y: 40, rot: 0, orientation: 'upright' }] })) }));
    await game.ev('draw=()=>{};loadLayout(12);0'); // after the 12 of your own: a real one, to play a match on
    const at = `${width} x ${height}: `;
    for (const [name, open] of Object.entries(CARDS)) {
      await game.ev(open + ';0');
      if (shots) await page.screenshot({ path: `${shots}/${width}x${height}-${name.replace(/ /g, '-')}.jpg`, type: 'jpeg', quality: 80 });
      const out = await game.ev(`(()=>{const c=$('cardIn').getBoundingClientRect(),L=[...$('cardIn').querySelectorAll('.acts button,.back button')];return L.length?L.filter(b=>{const r=b.getBoundingClientRect();return r.top<c.top||r.bottom>c.bottom||r.width<80||!b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}).map(b=>b.textContent):['no buttons']})()`);
      check(!out.length, at + name + (out.length ? ', out of view: ' + out.join(', ') : ''));
    }
    await game.ev(`setPause(false);toMenu();$('card').hidden=true;0`);
    await game.frame.locator('#ln').tap();
    if (shots) await page.screenshot({ path: `${shots}/${width}x${height}-layouts.jpg`, type: 'jpeg', quality: 80 });
    await game.frame.locator('#lays .li', { hasText: 'Field 9' }).tap();
    check((await game.ev(`[layoutName,$('ln').textContent,$('lays').hidden].join()`)) === 'Field 9,Field 9,true', at + 'a layout is picked from Switch layout');
    await game.ev(`$('plans').click();0`);
    await game.frame.locator('#pl .pick').tap();
    await game.frame.locator('#card .prow', { hasText: 'Field 3' }).tap();
    check((await game.ev(`[layoutName,document.querySelector('#pl .pick').textContent,$('card').hidden,$('plan').hidden].join()`)) === 'Field 3,Field 3,true,false', at + 'and in Plays');
  }));
  await browser.close();
  console.log(failures ? `${failures} FAILED` : 'ALL PASS');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
