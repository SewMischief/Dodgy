// The game on fields of your own, handed over the way the app does it: own colors, edited sizes, a bunker you added, a wedge
// flipped over, no bunkers at all, bunkers on the start, and one whose kind is gone. Then Close.
//   node scripts/e2e/play/saved-fields.cjs [--shots=/some/folder]
const { launch } = require('./open.cjs');
const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m, saw) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}${ok ? '' : ' ' + JSON.stringify(saw)}`);
  if (!ok) failures++;
};
const put = (typeId, x, y, more) => ({ id: typeId + x + y, typeId, x, y, rot: 0, orientation: 'upright', ...more });

(async () => {
  const browser = await launch();
  const page = await browser.page({ viewport: { width: 844, height: 390 }, hasTouch: true });
  const fields = [
    { id: 'mine', name: 'My <b>field', bunkers: [
      put('can', 40, 60, { body: '#123456', cap: '#abcdef' }), put('mine-box', 60, 30, { rot: 45 }), put('giantwedge', 60, 90, { orientation: 'lying', over: true }),
      put('startbase', 2, 60), put('gone', 70, 70), put('dorito', 110, 60, { flip: true, rot: 270 }) ] },
    { id: 'empty', name: 'Empty', bunkers: [] },
    { id: 'blocked', name: 'Blocked start', bunkers: [put('can', 4, 60), put('can', 146, 60, { flip: true }), put('snake', 8, 57), put('can', 4, 64), put('dorito', 50, 40), put('can', 60, 80), put('snake', 75, 60), put('dorito', 100, 40), put('can', 90, 80)] },
    { id: 'twin', name: 'World Cup 2026', bunkers: [put('can', 75, 60)] },
  ];
  const { frame, ev, said } = await page.openInApp((s) => ({
    ...s,
    fields,
    phone: true,
    body: '#0a7d32',
    cap: '#f2c200',
    library: [...s.library.map((t) => (t.id === 'can' ? { ...t, length: 6, width: 6, height: 4 } : t)), { id: 'mine-box', name: 'My box', shape: 'box', length: 8, width: 2, height: 3 }],
  }));

  check((await frame.locator('#ln').innerText()) === 'My <b>field', 'it opens on the field you were on', await frame.locator('#ln').innerText());
  const mine = await ev('LAYOUTS[0].bunkers.map(b=>{const k=kind(b.type);return[b.type,k.h,b.col[0],b.col[1],Math.max(...k.p.map(p=>p[0]))-Math.min(...k.p.map(p=>p[0]))]})');
  const of = (k) => mine.find((b) => b[0].startsWith(k));
  check(mine.length === 4, 'a start base and a bunker whose kind is gone are left out', mine);
  check(of('can')[1] === 4 && Math.abs(of('can')[4] - 6) < 0.2, 'an edited size is used', of('can'));
  check(of('can')[2] === '#123456' && of('can')[3] === '#abcdef', 'a bunker’s own colors are used', of('can'));
  check(of('dorito')[2] === '#0a7d32' && of('dorito')[3] === '#f2c200', 'the rest are the colors you picked for the field', of('dorito'));
  check(!!of('mine-box') && of('mine-box')[1] === 3, 'a bunker you added is there', of('mine-box'));
  check(of('giantwedge')?.[0] === 'giantwedge-lying-over', 'a wedge flipped over stays flipped over', of('giantwedge'));

  // Paint stops at every one of them.
  const open = await ev(`(()=>{loadLayout(0);return B.filter(b=>!solid(b.x,b.y,b.h*.5)).map(b=>b.type)})()`);
  check(!open.length, 'paint stops at every bunker', open);

  // Every one of them plays for a while, every way to play.
  const played = await ev(`(()=>{const out={};for(let i=0;i<4;i++)for(const mode of ['match','practice','drill'])for(const size of [1,5]){opt.mode=mode;opt.size=size;opt.recap=false;loadLayout(i);startMatch();let bad=0;for(let k=0;k<1500;k++){tick(1/60);if(P.some(p=>!Number.isFinite(p.x+p.y)||p.x<-3||p.x>153||p.y<-3||p.y>123))bad++}const you=P[0];out[LAYOUTS[i].key+' '+mode+' '+size]=[phase,bad]}return out})()`);
  check(Object.values(played).every(([, bad]) => !bad), 'matches, Practice, and the drill run on all four', played);
  // Nobody is stuck in a blocked start. In each of five, how far whoever got the least far ran: 3 ft if they're shut in, and otherwise 40 or more.
  // Paint can't get anyone out here, because some stop a few feet out to hold a lane, and only run on after that. Rec can be a second late off the buzzer too, so it's 10 seconds.
  const out = await ev(`[1,2,3,4,5].map(()=>{opt.mode='match';opt.size=5;opt.recap=false;loadLayout(2);startMatch();while(phase!=='live')tick(1/60);const at=P.map(p=>(p.safe=99,[p.x,p.y]));const far=P.map(()=>0);for(let k=0;k<600;k++){tick(1/60);P.forEach((p,i)=>far[i]=Math.max(far[i],Math.hypot(p.x-at[i][0],p.y-at[i][1])))}return Math.round(Math.min(...far.slice(1)))})`);
  check(out.every((d) => d > 20), 'bunkers standing on the start are left out, so nobody begins shut in', out);

  // Plays keep to their own field, and a saved field named like a built-in one stays itself.
  check((await ev(`[layoutAt('twin'),layoutAt('mine'),LAYOUTS[layoutAt('World Cup 2026')].bunkers.length>40]`)).join() === '3,0,true', 'a play goes to its own field, by id, and to the built-in ones by name');

  check((await ev(`!opt.all&&$('bD').classList.contains('gone')`)) === true, 'an iPhone starts with fewer buttons');
  if (shots) await page.screenshot({ path: `${shots}/saved-field.jpg`, type: 'jpeg', quality: 80 });
  await frame.locator('#leave').dispatchEvent('click');
  await page.waitForTimeout(200);
  check((await said()) === 'close', 'Close tells the app');
  await browser.close();
  process.exitCode = failures ? 1 : 0;
})();
