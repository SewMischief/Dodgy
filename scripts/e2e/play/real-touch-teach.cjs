// Teach the AI with real touches: a tap right after a quick drag must count. The browser once took the drag for a scroll and swallowed it.
const { launch } = require('./open.cjs');
(async () => {
  const b = await launch();
  const p = await b.page({ viewport: { width: 393, height: 760 }, hasTouch: true, isMobile: true });
  await p.open();
  await p.evaluate("localStorage.removeItem('dodgy:fps:lines');loadLayout(0);$('plans').click();document.querySelector('#pl [data-p=teach]').click()");
  const cdp = await p.context().newCDPSession(p), T = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ id: 1, x: q[0], y: q[1] }] : [] });
  const at = (x, y) => p.evaluate(`(()=>{const r=pcv.getBoundingClientRect(),q=p2(${x},${y});return[r.left+q[0],r.top+q[1]]})()`);
  let lost = 0;
  for (let k = 0; k < 6; k++) {
    const from = await at(4, 60), to = await at(22, 98);
    await T('touchStart', from);
    for (let i = 1; i <= 5; i++) await T('touchMove', from.map((v, j) => v + ((to[j] - v) * i) / 5));
    await T('touchEnd');
    if ((await p.evaluate('TE.L.length')) !== 1) throw Error('the drag drew no line');
    const u = await p.locator('#pl [data-p=back]').boundingBox();
    await T('touchStart', [u.x + u.width / 2, u.y + u.height / 2]);
    await p.waitForTimeout(60);
    await T('touchEnd');
    await p.waitForTimeout(250);
    if (await p.evaluate('TE.L.length')) { lost++; await p.evaluate("document.querySelector('#pl [data-p=back]').click()"); }
  }
  console.log(lost ? `FAILED ${lost} of 6 taps on Undo were lost` : 'ok all 6 taps on Undo, right after a drag, counted');
  if (lost) process.exitCode = 1;
  await b.close();
})().catch((e) => { console.log('FAILED', e); process.exit(1); });
