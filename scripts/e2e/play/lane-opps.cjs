// node scripts/e2e/play/lane-opps.cjs (run after a build): lanes drawn from bunkers on our side to bunkers on theirs, the way a coach draws them.
// Whoever a lane is for stands beside or behind that bunker, never in it, and you're never in one either.
const { launch } = require('./open.cjs');

(async () => {
  const { startOn } = await import('../../../src/lanes/lanes.ts'), { hormesis2023 } = await import('../../../src/lib/duelLayouts.ts');
  const browser = await launch(), page = await browser.page({ viewport: { width: 844, height: 390 }, hasTouch: true });
  await page.addInitScript(() => {
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
    if (window.top === window) return;
    const raf = requestAnimationFrame;
    let k = 0;
    window.requestAnimationFrame = (f) => (k++ < 1 ? raf(f) : 0);
  });
  const { frame, ev } = await page.openInApp((s) => ({ ...s, lane: { x: 12, y: 60, look: 0, here: true, name: 'T', opps: [], save: true } }));
  await frame.waitForFunction(() => globalThis.__ev('typeof laneOn!=="undefined"&&laneOn'), null, { timeout: 60000 });
  const B = await ev(`(()=>{laneMake=()=>{};laneUI=()=>{};return B.filter(b=>b.type!=='start').map(b=>[b.x,b.y])})()`);
  const lanes = B.filter((q) => q[0] < 75).flatMap((a) => B.filter((q) => q[0] > 75).map((b) => [...a, ...b])).filter((_, i) => i % 7 === 0);
  let bad = 0;
  for (const points of lanes) {
    const start = startOn({ id: 'x', layer: 'lane', points }, [], true);
    const r = await ev(`((s)=>{for(const k in LANE)delete LANE[k];Object.assign(LANE,s);laneStart();const m=P[0],e=P.find(q=>q.side);return{you:!!solid(m.x,m.y,1),opp:laneIn(px(e),py(e)),off:hyp(px(e)-s.opps[0].x,py(e)-s.opps[0].y)}})(${JSON.stringify(start)})`);
    if (r.you || r.opp || r.off > 12) {
      bad++;
      console.log('FAIL', points.map(Math.round).join(' '), JSON.stringify(r));
    }
  }
  console.log(bad || lanes.length < 20 ? `${bad} of ${lanes.length} FAILED` : `all good: ${lanes.length} lanes`);
  // on a layout with its own start boxes, they're where that layout has them, and the five opps who stand in are on it too
  const own = await page.openInApp((s) => ({ ...s, fields: [hormesis2023()], lane: { x: 46, y: 60, look: 0, here: true, name: 'T', opps: [], save: true } }));
  await own.frame.waitForFunction(() => globalThis.__ev('typeof laneOn!=="undefined"&&laneOn'), null, { timeout: 60000 });
  const duel = await own.ev(`({boxes:B.filter(b=>b.type==='start').map(b=>Math.round(b.x)),opps:P.filter(p=>p.side&&!p.gone).map(p=>[Math.round(p.x),Math.round(p.y)])})`);
  const fine = duel.boxes.join() === '36,114' && duel.opps.length === 5 && duel.opps.every(([x, y]) => x > 75 && x < 114 && Math.abs(y - 60) < 25);
  console.log(fine ? 'all good: the 1v1 layout' : 'FAILED on the 1v1 layout', JSON.stringify(duel));
  if (!fine) bad++;
  await browser.close();
  process.exit(bad || lanes.length < 20 ? 1 : 0);
})().catch((e) => {
  console.log('FAILED', e.message.slice(0, 900));
  process.exit(1);
});
