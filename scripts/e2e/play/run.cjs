// Runs one check inside the game, or all of them:
//   node scripts/e2e/play/run.cjs [name] [--size=844x390] [--shots=/some/folder]
// Each check is a list of [name, code]. The code runs in the game with its clock stopped, and what it returns is printed. A name
// that doesn't start with _ also takes a picture. Page errors print as ERR. It exits with 1
// if a check failed, anything came out STUCK, or a check's `bad` list has something in it.
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { launch } = require('./open.cjs');

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
const [width, height] = arg('size', '844x390').split('x').map(Number);
const names = readdirSync(__dirname).filter((f) => f !== 'run.cjs' && f.endsWith('.cjs') && /^module\.exports\s*=\s*\[/m.test(readFileSync(join(__dirname, f), 'utf8'))).map((f) => f.slice(0, -4));

(async () => {
  const browser = await launch();
  for (const name of only ? [only] : names) {
    console.log('\n' + name);
    const page = await browser.page({ viewport: { width, height }, hasTouch: true });
    // Only pictures, and the checks that read colors back, need anything drawn. Drawing is most of the time on a computer without a GPU.
    const steps = require('./' + name + '.cjs');
    if (!arg('shots') && !steps.some(([, code]) => /WebGLRenderTarget|readPixels/.test(code)))
      await page.addInitScript(() => {
        for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
      });
    await page.addInitScript(() => {
      const raf = requestAnimationFrame;
      let k = 0;
      window.requestAnimationFrame = (f) => (k++ < 1 ? raf(f) : 0);
    });
    await page.open();
    for (const [step, code] of steps) {
      const r = await page.evaluate(code).catch((e) => 'FAILED ' + e.message.split('\n')[0]);
      if (r !== undefined) console.log(step, JSON.stringify(r));
      if (/^"FAILED |STUCK/.test(JSON.stringify(r) ?? '') || r?.bad?.length) process.exitCode = 1;
      if (step[0] !== '_' && arg('shots')) await page.screenshot({ path: join(arg('shots'), step + '.jpg'), type: 'jpeg', quality: 80 });
    }
    await page.context().close();
  }
  await browser.close();
})();
