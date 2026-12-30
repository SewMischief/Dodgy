// Plays with real touches: a tap right after a quick drag must count. The browser once took the drag for a scroll and swallowed it.
const { launch } = require('./open.cjs');
(async () => {
  const b = await launch();
  const p = await b.page({ viewport: { width: 393, height: 760 }, hasTouch: true, isMobile: true });
  await p.open();
  await p.evaluate("loadLayout(0);$('plans').click();document.querySelector('#pl [data-p=newb]').click()");
  const cdp = await p.context().newCDPSession(p), T = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ id: 1, x: q[0], y: q[1] }] : [] });
  const at = (x, y) => p.evaluate(`(()=>{const r=pcv.getBoundingClientRect(),q=p2(${x},${y});return[r.left+q[0],r.top+q[1]]})()`);
  let lost = 0;
  for (let k = 0; k < 6; k++) {
    await p.evaluate('one().steps=[{k:"run",to:[40,90]}];planUI()');
    const from = await at(40, 90), to = await at(60, 30);
    await T('touchStart', from);
    for (let i = 1; i <= 5; i++) await T('touchMove', from.map((v, j) => v + ((to[j] - v) * i) / 5));
    await T('touchEnd');
    if ((await p.evaluate('one().steps[0].to[1]')) > 50) throw Error('the drag didn’t move the run');
    const u = await p.locator('#pl [data-p=undo]').boundingBox();
    await T('touchStart', [u.x + u.width / 2, u.y + u.height / 2]);
    await p.waitForTimeout(60);
    await T('touchEnd');
    await p.waitForTimeout(250);
    if (await p.evaluate('one().steps.length')) lost++;
  }
  console.log(lost ? `FAILED ${lost} of 6 taps on Undo were lost` : 'ok all 6 taps on Undo, right after a drag, counted');
  if (lost) process.exitCode = 1;
  await b.close();
})().catch((e) => { console.log('FAILED', e); process.exit(1); });
