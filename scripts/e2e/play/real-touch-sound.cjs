// Sound comes back after you leave for another app: real finger taps, listening to what the game really puts out.
//   node scripts/e2e/play/real-touch-sound.cjs
// iPhones and iPads can leave a page's sound dead when another app was in front, in one of two ways (bugs.webkit.org 276016 and
// 276687): it's stuck on "interrupted", or it says "running" and is silent. Resuming it does nothing. A new one only plays if a tap
// makes it, and a finger going down isn't a tap yet. This computer's sound does none of that, so `iPhone` below acts it out.
const { launch } = require('./open.cjs');

const iPhone = (how) => {
  const Real = window.AudioContext;
  let tap = false;
  for (const k of ['click', 'touchend', 'keydown']) addEventListener(k, () => ((tap = true), setTimeout(() => (tap = false))), true);
  const all = [];
  window.AudioContext = class extends Real {
    constructor() {
      super();
      this.ears = super.createAnalyser();
      this.ears.fftSize = 32768;
      this.ears.connect(super.destination);
      this.allowed = tap;
      if (!tap) super.suspend();
      all.push(this);
    }
    get destination() {
      return this.ears ?? super.destination;
    }
    get state() {
      return this.dead ?? super.state;
    }
    resume() {
      if (this.dead) return new Promise(() => {});
      this.allowed ||= tap;
      return this.allowed ? super.resume() : new Promise(() => {});
    }
  };
  let hidden = false;
  Object.defineProperty(document, 'hidden', { get: () => hidden });
  window.away = (on) => {
    hidden = on;
    if (on) for (const a of all) (a.dead = how), a.ears.disconnect();
    document.dispatchEvent(new Event('visibilitychange'));
  };
  /** How loud the loudest thing you could have heard lately is. */
  window.heard = () => Math.max(0, ...all.filter((a) => !a.dead && a.state === 'running').map((a) => {
    const d = new Float32Array(a.ears.fftSize);
    a.ears.getFloatTimeDomainData(d);
    return d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  }));
  window.open = () => all.filter((a) => a.state !== 'closed' && !a.dead).length;
};

let failures = 0;
const check = (ok, m, saw) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}${ok ? '' : ' ' + JSON.stringify(saw)}`);
  if (!ok) failures++;
};

(async () => {
  const b = await launch();
  const one = async (how) => {
    const p = await b.page({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await p.addInitScript(iPhone, how);
    // Nothing needs drawing here.
    await p.addInitScript(() => {
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
    });
    await p.open();
    await p.evaluate("opt.mode='practice';opt.prac='still';opt.sound=true;menu();0");
    // The quieter of your shot and an opp's right beside you.
    const shoot = async () => {
      const L = [];
      for (const shot of ["sfx('shot')", "sfx('shot',P[0].x+2,P[0].y,P.find(p=>p.side).i)"]) {
        await p.waitForTimeout(900); // anything before is over
        await p.evaluate(shot + ';0');
        await p.waitForTimeout(300);
        L.push(await p.evaluate('heard()'));
      }
      return +Math.min(...L).toFixed(3);
    };
    await p.tap('#play');
    await p.until("phase==='live'");
    let v = await shoot();
    check(v > 0.015, `${how}: you hear shots`, v);
    for (const n of [1, 2]) {
      await p.evaluate('away(true);away(false);0');
      check(await p.evaluate("paused&&!$('card').hidden"), `${how}: leaving pauses the game (${n})`);
      await p.tap('#card [data-a=resume]');
      v = await shoot();
      check(v > 0.015, `${how}: you hear shots after coming back (${n})`, v);
    }
    // With a keyboard, no tap at all
    await p.evaluate('away(true);away(false);0');
    await p.keyboard.press('Escape');
    check(await p.evaluate('!paused'), `${how}: Escape goes back to the game`);
    v = await shoot();
    check(v > 0.015, `${how}: you hear shots after coming back with Escape`, v);
    // Sound off and back on, from Settings
    await p.tap('#pause');
    await p.tap('#nav [data-a=settings]');
    await p.tap('#card [data-t=sound]');
    await p.evaluate('away(true);away(false);0');
    await p.tap('#card [data-t=sound]');
    await p.tap('#card [data-a=viewok]');
    await p.tap('#card [data-a=resume]');
    v = await shoot();
    check(v > 0.015, `${how}: you hear shots after turning Sound off and on`, v);
    check((await p.evaluate('window.open()')) === 1, `${how}: only one sound output is left open`, await p.evaluate('window.open()'));
    await p.evaluate("$('nav').querySelector('[data-go]').click();0");
    await p.waitForTimeout(300);
    check((await p.evaluate('window.open()')) === 0, `${how}: closing Play leaves none open`, await p.evaluate('window.open()'));
    await p.context().close();
  };
  await Promise.all(['interrupted', 'running'].map(one));
  await b.close();
  process.exit(failures ? 1 : 0);
})();
