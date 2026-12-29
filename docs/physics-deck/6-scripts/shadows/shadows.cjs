// Draws the four 3 v 3 safe ground slides (24 to 27) as black fog with an exact edge, each one both ways: dark = danger, and dark = safe.
//   node docs/physics-deck/6-scripts/shadows/shadows.cjs [folder]     (then: python3 scripts/build-deck.py)
// ONLY=26 draws just that slide. It opens the app's own Play page for the real layout, bunker shapes, and turf, and uses the app's own ball flight (src/physics/lanes.ts).
// Our three shoot from 5 ft up at a crouched player, 3'6", low arc, 3 g at 290 fps. The fog's texture is only for looks: where it starts
// and stops comes from the shots, worked out every 1.5 inches.
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const root = resolve(__dirname, '../../../..');
const { launch } = require(join(root, 'scripts/e2e/play/open.cjs'));
const out = resolve(process.argv[2] ?? join(root, 'docs/physics-deck/5-deck-text-and-pictures'));

const BOX = [[3, 56.5], [3, 60], [3, 63.5]], STEP = [[3, 54], [5.5, 60], [3, 66]];
const SETUP = 'One target height everywhere: a crouched player, 3\'6". Low arc, 3 g at 290 fps. Real bunker shapes from the app.';
const KEY = {
  danger: [['fog', 'Black fog', 'all 3 can hit you'], ['thin', 'Thin fog', 'only 1 or 2 can'], ['clear', 'Clear', 'safe: none of the 3 can']],
  safe: [['fog', 'Black fog', 'safe: none of the 3 can hit you'], ['thin', 'Thin fog', 'only 1 or 2 can'], ['clear', 'Clear', 'all 3 can']],
};
// The ground one step opens: its name on the slide, and its color. To try another: GAIN='Purple #b45cff'
const [GAIN_NAME, GAIN_COLOR] = (process.env.GAIN ?? 'Pink #ff3fa4').split(' ');
const GAIN = {
  danger: [['gain', GAIN_NAME, 'opened up by the step'], ['fog', 'Fog', 'they could already hit you'], ['clear', 'Clear', 'still safe']],
  safe: [['gain', GAIN_NAME, 'opened up by the step'], ['fog', 'Black fog', 'still safe'], ['clear', 'Thin fog or clear', 'they could already hit you']],
};
const SLIDES = [
  { n: 24, pic: 'X', id: 'shadows', title: 'Safe ground: where paint can’t reach', flat: true, guns: BOX, key: KEY, lead: 'Our three (yellow) fire from the start box (left, center, and right) at a 5 ft shooting height.', foot: SETUP },
  { n: 25, pic: 'Y', id: 'shadows-3d', title: 'Safe ground in 3D: one side', guns: BOX, key: KEY, lead: 'Our three at the box (yellow), 5 ft shooting height. The slide before, in 3D.', foot: SETUP },
  { n: 26, pic: 'Z', id: 'step-gain', title: 'What one step buys you', guns: STEP, before: BOX, key: GAIN, lead: `${GAIN_NAME} was safe from the box. After one step each, they can hit you there.`, foot: 'About 540 sq ft opens up, mostly thin slivers along the edges of the safe ground. One step: left toward the Doritos, center forward, right toward the snake, 2.5 ft each. ' + SETUP },
  { n: 27, pic: 'AA', id: 'shadows-step', title: 'Safe ground in 3D: three starters, one step', guns: STEP, key: KEY, lead: 'Each of the 3 takes one 2.5 ft step in 0.65 s, then fires.', foot: 'Safe ground on their half drops from 28% to 23%. ' + SETUP },
];

// ---- In the game's page ----

/** For each spot and each shooter: the lowest a low-arc ball can get there over the bunkers, in feet. Lowest first. */
function lowest(guns) {
  const K = 8, W = 150 * K, H = 120 * K, top = new Float32Array(W * H), ball = 0.057;
  for (const b of B)
    for (let j = Math.max(0, ((b.y - b.r) * K) | 0); j < Math.min(H, (b.y + b.r) * K + 1); j++)
      for (let i = Math.max(0, ((b.x - b.r) * K) | 0); i < Math.min(W, (b.x + b.r) * K + 1); i++) top[j * W + i] = Math.max(top[j * W + i], hAt(b, (i + 0.5) / K, (j + 0.5) / K));
  const low = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat;
  const safe = new Uint8Array(W * H); // open ground on their half none of the three can hit
  let open = 0;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / K, y = (j + 0.5) / K, o = (j * W + i) * 4;
      const v = guns.map(([gx, gy]) => {
        const dx = x - gx, dy = y - gy, d = Math.hypot(dx, dy), s = RISE[Math.min(160, Math.round(d))], m = Math.ceil(d / 0.2);
        let z = 0;
        for (let k = Math.ceil(m * 0.02); k < m; k++) {
          const f = k / m, h = top[(((gy + dy * f) * K) | 0) * W + (((gx + dx * f) * K) | 0)];
          if (h < 0.01) continue;
          const a = (f * 40) | 0, rise = s[a] + (s[Math.min(40, a + 1)] - s[a]) * (f * 40 - a);
          z = Math.max(z, (h + ball - rise - 5) / f + 5);
        }
        return Math.min(z, 12);
      }).sort((a, b) => a - b);
      for (let k = 0; k < 3; k++) low[o + k] = half(v[k]);
      if (x > 75 && !top[j * W + i]) {
        open++;
        if (v[0] > 3.5) safe[j * W + i] = 1;
      }
    }
  const t = new THREE.DataTexture(low, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return { t, safe, open: open / K / K };
}

const FOG = `
varying vec2 u; uniform sampler2D tZ, tOld, tD; uniform mat4 inv; uniform vec3 eye; uniform float safe, gain;
const vec3 dark = vec3(.001, .0013, .002), lite = vec3(.16, .18, .20), warm = vec3(${GAIN_COLOR.match(/\w\w/g).map((h) => ((parseInt(h, 16) / 255) ** 2.2).toFixed(3))});
float h3(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p) { return .5 * n3(p) + .27 * n3(p * 2.1 + 7.) + .15 * n3(p * 4.3 + 3.) + .08 * n3(p * 8.9); }
// how many of the three can hit a crouched player here
float hits(sampler2D t, vec2 q) { vec3 s = 1. - smoothstep(3.42, 3.58, texture2D(t, q / vec2(150., 120.)).xyz); return s.x + s.y + s.z; }
float count(vec2 q) { float c = hits(tZ, q); return safe > .5 ? 3. - c : c; }
float opened(vec2 q) { return gain * step(.5, hits(tZ, q)) * (1. - step(.5, hits(tOld, q))); }
// the exact line around the safe ground
float line(vec2 q, float r) { float s = 0., z = step(.5, hits(tZ, q)); for (int i = 0; i < 8; i++) { float a = float(i) * .7854; s = max(s, abs(step(.5, hits(tZ, q + vec2(cos(a), sin(a)) * r)) - z)); } return s * (1. - z); }
`;
const FLAT = FOG + `
void main() { vec2 p = vec2(u.x * 150., (1. - u.y) * 120.), q = abs(fract(p / 10. - .5) - .5) * 10.; vec3 g = vec3(.055, .24, .085);
  g = mix(g, vec3(.5), .3 * (1. - smoothstep(.06, .13, min(q.x, q.y)))); if (abs(p.x - 75.) < .2) g = mix(g, vec3(1.), .6);
  float c = count(p), n = fb(vec3(p.x * .16, 1., p.y * .16) + 3.), f = fb(vec3(p.x * .55, 2., p.y * .55));
  float a = c < 1. ? c * .30 : c < 2. ? mix(.30, .55, c - 1.) : mix(.55, .96, c - 2.); a *= mix(.72 + .5 * n, 1., smoothstep(2., 3., c));
  vec3 o = mix(g, mix(dark, lite, smoothstep(.30, .72, n * .6 + f * .4) * .07 + (3. - c) * .05), clamp(a, 0., .99));
  gl_FragColor = vec4(pow(mix(o, vec3(1.), line(p, .2) * .9), vec3(1. / 2.2)), 1.); }`;
const DEEP = FOG + `
void main() { vec4 w = inv * vec4(u * 2. - 1., texture2D(tD, u).r * 2. - 1., 1.); vec3 P = w.xyz / w.w, r = P - eye; float L = length(r); r /= L;
  // only through the foot of air the fog lies in, and only as far as whatever is in the way
  vec3 a = -eye / r, b = (vec3(150., 1., 120.) - eye) / r, mn = min(a, b), mx = max(a, b);
  float t0 = max(0., max(mn.x, max(mn.y, mn.z))), t1 = min(L, min(mx.x, min(mx.y, mx.z))), T = 1.; vec3 col = vec3(0.);
  if (t1 > t0) { float dt = (t1 - t0) / 48., j = h3(vec3(gl_FragCoord.xy, 1.));
    for (int i = 0; i < 48; i++) { vec3 p = eye + r * (t0 + dt * (float(i) + j)); float c = count(p.xz), o = opened(p.xz); if (c < .02 && o < .5) continue;
      float n = fb(p * vec3(.16, .35, .16) + 3.), f = fb(p * vec3(.5, .9, .5)), den = c < 1. ? c * .45 : c < 2. ? mix(.45, 1., c - 1.) : mix(1., 5., c - 2.), lit = smoothstep(.30, .72, n * .65 + f * .35);
      vec3 q = mix(dark, lite, lit * (.35 + .65 * p.y) * .09 + (3. - c) * .05); if (o > .5) { den = 6.; q = warm * (.75 + .5 * lit); }
      float A = 1. - exp(-den * (.55 + 1.1 * n) * dt); col += T * A * q; T *= 1. - A; if (T < .01) break; } }
  if (P.y < .25 && P.x > 0. && P.x < 150. && P.z > 0. && P.z < 120.) { float s = line(P.xz, .12 + L * .0009) * .95; col += s * T; T *= 1. - s; }
  gl_FragColor = vec4(pow(col, vec3(1. / 2.2)), 1. - T); }`;

function draw({ flat, guns, safe, W, H }) {
  gl.setPixelRatio(1);
  gl.setSize(W, H, false);
  const map = (g) => ((globalThis.MAPS3 ??= {})[JSON.stringify(g)] ??= lowest(g));
  const now = map(guns), old = OLD && map(OLD), full = new THREE.PlaneGeometry(2, 2), over = new THREE.Scene();
  const u = { tZ: { value: now.t }, tOld: { value: (old || now).t }, tD: { value: null }, inv: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, safe: { value: +safe }, gain: { value: OLD ? 1 : 0 } };
  const fog = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: flat ? FLAT : DEEP, depthTest: false, depthWrite: false, toneMapped: false,
    ...(flat ? {} : { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }) });
  const sheet = new THREE.Mesh(full, fog);
  sheet.frustumCulled = false;
  over.add(sheet);
  const pic = document.createElement('canvas');
  pic.width = W;
  pic.height = H;
  const x = pic.getContext('2d');
  gl.setRenderTarget(null);
  gl.clear();
  if (flat) {
    gl.render(over, new THREE.Camera());
    x.drawImage($('c'), 0, 0);
    x.scale(W / 150, H / 120);
    x.lineJoin = 'round';
    for (const b of B) {
      x.beginPath();
      b.p.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])));
      x.closePath();
      x.strokeStyle = '#fff';
      x.lineWidth = 0.45;
      x.stroke();
      x.fillStyle = b.col[0];
      x.fill();
    }
    for (const [gx, gy] of guns) {
      x.beginPath();
      x.arc(gx, gy, 1.4, 0, 7);
      x.fillStyle = '#ffd84a';
      x.fill();
      x.strokeStyle = '#111';
      x.lineWidth = 0.35;
      x.stroke();
    }
  } else {
    const c = new THREE.PerspectiveCamera(24, W / H, 1, 1400), men = new THREE.Group(), yellow = new THREE.MeshBasicMaterial({ color: 0xffd84a, toneMapped: false });
    c.position.set(-52, 98, 184);
    c.lookAt(74, 0, 63);
    c.updateMatrixWorld();
    for (const [gx, gy] of guns) {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 5, 20), yellow), head = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), yellow);
      body.position.set(gx, 2.5, gy);
      head.position.set(gx, 5.4, gy);
      men.add(body, head);
    }
    scene.add(men);
    // nothing but the field: no players, curtain walls, or haze
    for (const f of figs) if (f) f.g.visible = false;
    for (const o of scene.children) if (o.geometry?.type === 'PlaneGeometry' && o.geometry.parameters.height === 26) o.visible = false;
    for (const [o] of EDGE) o.visible = false;
    scene.fog = null;
    const far = new THREE.WebGLRenderTarget(W, H);
    far.depthTexture = new THREE.DepthTexture(W, H, THREE.FloatType);
    gl.setRenderTarget(far);
    gl.clear();
    gl.render(scene, c);
    gl.setRenderTarget(null);
    gl.render(scene, c);
    u.tD.value = far.depthTexture;
    u.inv.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
    u.eye.value.copy(c.position);
    gl.render(over, c);
    x.drawImage($('c'), 0, 0);
    scene.remove(men);
    far.dispose();
  }
  const ft = (is) => Math.round(now.safe.reduce((n, v, i) => n + (is(v, old?.safe[i]) ? 1 : 0), 0) / 64);
  const count = `safe ${ft((v) => v)} of ${Math.round(now.open)} open sq ft on their half (${Math.round((ft((v) => v) / now.open) * 100)}%)` + (old ? `, step opens ${ft((v, o) => !v && o)}, closes ${ft((v, o) => v && !o)}` : '');
  return JSON.stringify([count, pic.toDataURL('image/png')]);
}

// ---- The slide around the picture ----

const font = readFileSync(join(root, 'node_modules/@fontsource-variable/lexend/files/lexend-latin-wght-normal.woff2')).toString('base64');
const key = (rows) => `<div class="key">${rows.map(([k, a, b]) => `<span><i class="${k}"></i><b>${a}</b> = ${b}</span>`).join('')}</div>`;
// Same frame as the package's other pictures: build-deck.py cuts the 1920 x 1080 slide out of it.
const html = (s, way, img) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:L;src:url(data:font/woff2;base64,${font});font-weight:100 900}
*{box-sizing:border-box;margin:0}body{width:2000px;height:1250px;background:#0e2818;font-family:L;color:#f2eee6;position:relative}
.s{position:absolute;left:40px;top:40px;width:1920px;height:1080px;background:#0c1a14;overflow:hidden}.s>*{position:absolute}
.over{left:128px;top:62px;color:#ff7a1f;font-size:24px;font-weight:600;letter-spacing:.14em;text-transform:uppercase}
h1{left:128px;top:96px;font-size:68px;font-weight:600;letter-spacing:-.01em;white-space:nowrap}
img{border-radius:12px;display:block}.deep img{left:128px;top:204px;width:1664px;height:624px}.flat img{left:128px;top:204px;width:930px;height:744px}
.lead{font-size:30px;font-weight:600;line-height:1.35}.deep .lead{left:128px;right:128px;top:846px;text-align:center}.flat .lead{left:1106px;top:214px;width:690px}
.key{display:flex;font-size:25px;color:#b9c4bd}.key b{color:#f2eee6;font-weight:600}.key span{display:flex;align-items:center;gap:.4em}.deep .key{left:128px;right:128px;top:902px;justify-content:center;gap:52px}.flat .key{left:1106px;top:378px;flex-direction:column;gap:16px;font-size:28px}
i{width:34px;height:34px;border-radius:8px;border:2px solid #fff;flex:none}.fog{background:#050607}.thin{background:#365a40}.clear{background:#3f8550}.gain{background:${GAIN_COLOR}}
.big{left:1106px;top:590px;font-size:44px}.sub{left:1106px;top:654px;font-size:25px;color:#b9c4bd}.note{left:1106px;top:740px;width:690px;font-size:22px;font-style:italic;color:#8d9a92;line-height:1.35}
.foot{left:128px;right:128px;top:962px;font-size:22px;line-height:1.36;color:#b9c4bd}.flat .foot{top:978px}
.cap{position:absolute;left:40px;top:1144px;display:flex;align-items:center;gap:28px;font-size:52px;font-weight:700;color:#fff}.cap u{min-width:82px;height:82px;padding:0 18px;border-radius:41px;background:#f2eee6;color:#0e2818;display:grid;place-items:center;text-decoration:none}
</style><div class="s ${s.flat ? 'flat' : 'deep'}"><div class="over">Off the break · Midwest Open, Cincinnati · 3 v 3</div><h1>${s.title}</h1><img src="${img}">
<div class="lead">${s.lead}</div>${key(s.key[way])}${s.flat ? '<div class="big">28% of their half is safe</div><div class="sub">About 2,340 sq ft. After one 2.5 ft step each: 23%.</div><div class="note">Note: These bunkers are not modeled accurately. Everything is approximate. For now.</div>' : ''}
<div class="foot">${s.foot}</div></div><div class="cap"><u>${s.pic}</u>Slide ${s.n}${way === 'safe' ? ', dark = safe' : ''}: ${s.title}</div>`;

(async () => {
  mkdirSync(out, { recursive: true });
  // How far the real arc sits above a straight line from the gun to the target, by distance (ft) and place along it (0 to 40).
  const { laneFlight } = await import(join(root, 'src/physics/lanes.ts'));
  const rise = Array.from({ length: 161 }, (_, d) => {
    const p = laneFlight(Math.max(1, d), 5, 3.5).path;
    return Array.from({ length: 41 }, (_, i) => {
      const f = i / 40, k = Math.max(1, p.findIndex((q) => q.f >= f - 1e-9)), a = p[k - 1], b = p[k];
      return a.y + ((b.y - a.y) * (f - a.f)) / (b.f - a.f) - (5 - 1.5 * f);
    });
  });
  const app = await launch(), page = await app.page({ viewport: { width: 1000, height: 700 } });
  await page.addInitScript(() => {
    const raf = requestAnimationFrame;
    let k = 0;
    window.requestAnimationFrame = (f) => (k++ < 1 ? raf(f) : 0);
  });
  await page.open();
  await page.evaluate(`loadLayout(LAYOUTS.findIndex((l) => /Midwest/.test(l.name))); buildField(); 0`);
  // Straight into the slides through one page of its own, at the size the package's pictures are.
  const paper = await (await page.context().browser().newContext({ viewport: { width: 2000, height: 1250 } })).newPage();
  for (const s of SLIDES.filter((s) => !process.env.ONLY || s.n === +process.env.ONLY))
    for (const way of ['danger', 'safe']) {
      const size = s.flat ? { W: 1860, H: 1488 } : { W: 3328, H: 1248 };
      const [count, img] = JSON.parse(await page.evaluate(`{ const FLAT = ${JSON.stringify(FLAT)}, DEEP = ${JSON.stringify(DEEP)}, RISE = ${JSON.stringify(rise)}, OLD = ${JSON.stringify(s.before ?? null)}; ${lowest} ${draw} draw(${JSON.stringify({ flat: s.flat, guns: s.guns, safe: way === 'safe', ...size })}) }`));
      await paper.setContent(html(s, way, img));
      await paper.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
      const name = `${s.pic}-${s.n}-${s.id}${way === 'safe' ? '.safe' : ''}.jpg`;
      writeFileSync(join(out, name), await paper.screenshot({ type: 'jpeg', quality: 88 }));
      console.log(name, count);
    }
  await app.close();
})();
