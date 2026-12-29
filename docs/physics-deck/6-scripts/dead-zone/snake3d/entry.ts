import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadAvatars } from '/tmp/oldw/src/sandbox/avatar';
import snake from '/tmp/oldw/src/lib/shapes/snake-beam-full.json';
import cake from '/tmp/oldw/src/lib/shapes/cake-full.json';
declare const DATA: { end: number; angle: number; shot: number; sx: number; sz: number; pts: [number, number][] };
// Two snake beams end to end with a cake at one end; a player lies behind the cake, parallel to the beams.
// The shooter stands 15 ft out at 45 deg to the beams. Blue = ground where a 16 in target can't be hit (computed in mask.py).
// looks (Goldy, Dec 12: first too dark, then too bright): pick with ?tone=A|B|C|D
const LOOKS: Record<string, any> = {
  A: { turf: '#8fbf9c', grid: 'rgba(20,60,36,0.5)', txt: 'rgba(12,40,24,0.85)', sky: ['#cfe3ef', '#eef4f1', '#f7f9f8'], fog: 0xe4ede8, rim: 2.2, hemi: [0xffffff, 0x9fb8a8, 2.6], sun: 2.4, bunk: 0x9fb2a7, sh: 0.22, tm: 0, exp: 1 },
  B: { turf: '#5f8f6c', grid: 'rgba(235,245,238,0.35)', txt: 'rgba(240,248,242,0.85)', sky: ['#9fc2d8', '#cfdcd6', '#dfe6e1'], fog: 0xbfcfc6, rim: 0.9, hemi: [0xeaf2ff, 0x40584a, 1.1], sun: 2.6, bunk: 0xb9c7be, sh: 0.38, tm: 1, exp: 1.0 },
  C: { turf: '#6f8f78', grid: 'rgba(235,245,238,0.32)', txt: 'rgba(240,248,242,0.85)', sky: ['#b9c6cc', '#d3dad7', '#dde2df'], fog: 0xc9d1cd, rim: 0.6, hemi: [0xf2f5f7, 0x56675c, 1.9], sun: 0.9, bunk: 0xc3cec7, sh: 0.18, tm: 1, exp: 0.95 },
  E: { turf: '#557a63', grid: 'rgba(242,238,230,0.28)', txt: 'rgba(242,238,230,0.85)', sky: ['#2b4a3a', '#8da698', '#b9c8bf'], fog: 0xa9bcb1, rim: 0.8, hemi: [0xf2eee6, 0x3a5142, 1.55], sun: 2.8, bunk: 0xd9d3c6, sh: 0.36, tm: 1, exp: 1.15 },
  F: { turf: '#ece6d9', grid: 'rgba(12,26,20,0.2)', txt: 'rgba(12,26,20,0.7)', sky: ['#f2eee6', '#f2eee6', '#f2eee6'], fog: 0xf2eee6, rim: 0.6, hemi: [0xffffff, 0xd8d2c4, 2.0], sun: 1.6, bunk: 0xbcc6bf, sh: 0.25, tm: 1, exp: 1.0 },
  N: { turf: '#2c7a40', grid: 'rgba(242,238,230,0.13)', txt: 'rgba(242,238,230,0.85)', sky: ['#1a201f', '#1a201f', '#1a201f'], fog: 0x1a201f, rim: 1.0, hemi: [0xffffff, 0x6a7a72, 1.7], sun: 2.6, bunk: 0xd9d3c6, sh: 0.3, tm: 1, exp: 1.1 },
  L: { turf: '#2a7a42', grid: 'rgba(255,255,255,0.22)', txt: '#fff', sky: ['#8fc2f1', '#c3def5', '#c3def5'], fog: 0xa3cdf2, rim: 0.8, hemi: [0xffffff, 0x7a9a80, 1.9], sun: 2.8, bunk: 0xd8234a, sh: 0.3, tm: 1, exp: 1.05 },
  D: { turf: '#24402f', grid: 'rgba(242,238,230,0.22)', txt: 'rgba(242,238,230,0.8)', sky: ['#0c1a14', '#13281e', '#1a3326'], fog: 0x15291f, rim: 1.4, hemi: [0xdfe9ff, 0x0c1a14, 0.9], sun: 2.2, bunk: 0xc9d4cc, sh: 0.45, tm: 1, exp: 1.05 },
};
const LK = LOOKS[new URLSearchParams(location.search).get('tone') || 'B'];
const q = new URLSearchParams(location.search);
const W = +(q.get('w') || 1664), H = +(q.get('h') || 620);
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(W, H); r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = true; if (LK.tm) { r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = LK.exp; } r.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene();
{
  const g = document.createElement('canvas'); g.width = 4; g.height = 512; const gc = g.getContext('2d')!;
  const gr = gc.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, LK.sky[0]); gr.addColorStop(0.6, LK.sky[1]); gr.addColorStop(1, LK.sky[2]);
  gc.fillStyle = gr; gc.fillRect(0, 0, 4, 512); const bt = new THREE.CanvasTexture(g); bt.colorSpace = THREE.SRGBColorSpace; scene.background = bt;
}
scene.fog = new THREE.Fog(LK.fog, q.get('lit') ? 60 : 32, q.get('lit') ? 260 : 85);
const rim = new THREE.DirectionalLight(0xdfeee6, LK.rim); rim.position.set(40, 25, 40); scene.add(rim);
scene.add(new THREE.HemisphereLight(LK.hemi[0], LK.hemi[1], LK.hemi[2]));
const sun = new THREE.DirectionalLight(0xfff6e8, LK.sun); sun.position.set(-12, 40, 26); sun.target.position.set(14, 0, 2); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 6; sun.shadow.bias = -0.0004;
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 }); sun.shadow.camera.updateProjectionMatrix();
const ANG = DATA.shot, ux = Math.cos(ANG), uz = Math.sin(ANG);
const SX = DATA.sx, SZ = DATA.sz; // shooter spot
const along = (s: number, y: number) => new THREE.Vector3(SX + s * ux, y, SZ + s * uz);
(async () => {
  const load = async (f: string) => { const i = new Image(); i.src = f; await i.decode(); return i; }; const hole = await load('hole.png'), edge = await load('edge.png'); const SAFE = !!q.get('safe');
  // turf with a to-scale grid (1 ft and 5 ft lines) plus the computed dead zone
  const PX = 36, GX0 = -30, GZ0 = -30, GS = 110;
  const cv = document.createElement('canvas'); cv.width = GS * PX; cv.height = GS * PX; const c = cv.getContext('2d')!;
  c.fillStyle = LK.turf; c.fillRect(0, 0, cv.width, cv.height);
  // black fog, in clumps (same two grays as the 3 v 3 slides), over the ground they can hit; the exact line is white
  const lay = (img: CanvasImageSource, g: CanvasRenderingContext2D) => g.drawImage(img, (-4 - GX0) * PX, (-14 - GZ0) * PX, 64 * PX, 70 * PX);
  let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const NZ = 256, nz = [4, 8, 16, 32, 64].map((k) => ({ k, v: Array.from({ length: k * k }, rnd) }));
  const val = (u: number, w: number) => { let a = 0, t = 0, am = 1; for (const { k, v } of nz) { const x = u * k, y = w * k, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, F = f * f * (3 - 2 * f), G = g * g * (3 - 2 * g), at = (p: number, r: number) => v[(((r % k) + k) % k) * k + (((p % k) + k) % k)]; a += am * ((at(i, j) * (1 - F) + at(i + 1, j) * F) * (1 - G) + (at(i, j + 1) * (1 - F) + at(i + 1, j + 1) * F) * G); t += am; am *= 0.6; } return a / t; };
  const clump = document.createElement('canvas'); clump.width = clump.height = NZ; { const g = clump.getContext('2d')!, im = g.createImageData(NZ, NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NZ; i++) { const t = Math.min(1, Math.max(0, (val(i / NZ, j / NZ) - 0.32) / 0.36)), o = (j * NZ + i) * 4; im.data[o] = 13 + 56 * t; im.data[o + 1] = 14 + 57 * t; im.data[o + 2] = 17 + 60 * t; im.data[o + 3] = 255; } g.putImageData(im, 0, 0); }
  const fogC = document.createElement('canvas'); fogC.width = cv.width; fogC.height = cv.height; { const g = fogC.getContext('2d')!; const T = 27.5 * PX; for (let a = 0; a < cv.width; a += T) for (let b = 0; b < cv.height; b += T) g.drawImage(clump, a, b, T, T); g.globalCompositeOperation = SAFE ? 'destination-in' : 'destination-out'; lay(hole, g); }
  if (q.get('lit')) { const h = document.createElement('canvas'); h.width = 2560; h.height = 2800; const g = h.getContext('2d')!; g.drawImage(hole, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#86d45f'; g.fillRect(0, 0, h.width, h.height); lay(h, c); }
  else { c.globalAlpha = 0.97; c.drawImage(fogC, 0, 0); c.globalAlpha = 1; } lay(edge, c);
  // grid: 10 ft x 10 ft squares (Goldy, Dec 12: always)
  c.strokeStyle = LK.grid; c.lineWidth = 3;
  // lined up with the bunkers: a line runs along the beams' shooter-side edge (x = 13.85), crossings at every beam end (z = -10, 0, 10)
  for (let x = 13.85 - 40; x <= GX0 + GS; x += 10) { const u = (x - GX0) * PX; c.beginPath(); c.moveTo(u, 0); c.lineTo(u, cv.height); c.stroke(); }
  for (let z = -30; z <= GZ0 + GS; z += 10) { const v = (z - GZ0) * PX; c.beginPath(); c.moveTo(0, v); c.lineTo(cv.width, v); c.stroke(); }
  c.fillStyle = LK.txt; c.font = '700 54px Inter, Arial, sans-serif'; c.textAlign = 'center';
  if (!q.get('nolab')) for (let d = 5; d < DATA.end; d += 5) {
    const gx = SX + d * ux - 1.6 * uz, gz = SZ + d * uz + 1.6 * ux; // just left of the shot line, read from behind the shooter
    c.save(); c.translate((gx - GX0) * PX, (gz - GZ0) * PX); c.rotate(Math.atan2(ux, -uz)); c.fillText(d + ' ft', 0, 0); c.restore();
  }
  if (q.get('rings')) { // distance meter: thin rings around the shooter's feet every 5 ft, labeled (Goldy, Dec 12)
    const R = +(q.get('rings')), ld = (q.get('ldir') || '-0.2,-1').split(',').map(Number), ll = Math.hypot(ld[0], ld[1]);
    const ux2 = ld[0] / ll, uz2 = ld[1] / ll, tr = +(q.get('trot') || 2.2);
    for (let rr = 5; rr <= R; rr += 5) {
      c.strokeStyle = rr % 10 ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.6)'; c.lineWidth = rr % 10 ? 2.5 : 4;
      c.beginPath(); c.arc((SX - GX0) * PX, (SZ - GZ0) * PX, rr * PX, 0, Math.PI * 2); c.stroke();
      const lx = SX + rr * ux2, lz = SZ + rr * uz2;
      c.save(); c.translate((lx - GX0) * PX, (lz - GZ0) * PX); c.rotate(tr);
      c.font = '700 40px Inter, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const w = c.measureText(rr + ' ft').width + 22; 
      c.fillStyle = 'rgba(242,238,230,0.92)'; c.fillText(rr + ' ft', 0, 2); c.restore();
    }
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(GS, GS), new THREE.MeshBasicMaterial({ map: tex, toneMapped: !q.get('lit') }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(GX0 + GS / 2, 0, GZ0 + GS / 2); scene.add(ground);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(GS, GS), new THREE.ShadowMaterial({ opacity: LK.sh }));
  catcher.rotation.x = -Math.PI / 2; catcher.position.set(GX0 + GS / 2, 0.03, GZ0 + GS / 2); catcher.receiveShadow = true; scene.add(catcher);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshBasicMaterial({ toneMapped: !q.get('lit'), color: new THREE.Color(SAFE || q.get('lit') ? LK.turf : '#25282b') }));
  far.rotation.x = -Math.PI / 2; far.position.y = -0.02; scene.add(far);
  // the app's bunker meshes, placed exactly as in mask.py (centred on their footprint, sitting on the ground)
  const bunker = (d: any, L: number, Hh: number, Wd: number, ry: number, x: number, z: number) => {
    const s = [L / d.q, Hh / d.q, Wd / d.q]; const p = new Float32Array(d.position.length);
    for (let i = 0; i < p.length; i++) p[i] = d.position[i] * s[i % 3];
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(d.index); g = toCreasedNormals(g, Math.PI / 3);
    const o = new THREE.Group(); const bm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: LK.bunk, roughness: 0.85 })); bm.castShadow = true; o.add(bm); o.rotation.y = ry; o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o); const ctr = b.getCenter(new THREE.Vector3());
    o.position.set(x - ctr.x, -b.min.y, z - ctr.z); scene.add(o);
  };
  bunker(snake, 10, 2.5, 2.3, Math.PI / 2, 15, -5);
  bunker(snake, 10, 2.5, 2.3, Math.PI / 2, 15, 5);
  bunker(cake, 4.7, 3.83, 4.7, 0, 18.4953, 7.478); // on the far side: back flat against the beam side, front square to the beams, edge 2 in short of the beam end
  // the shot at the hiding player: the lowest ball that clears the beam, 10 balls, last one where it gets down to 16 in
  const balls: THREE.Vector3[] = []; const N = +(q.get('nb') || 10), s0 = +(q.get('s0') || 1.2);
  for (let n = 0; n < N; n++) {
    const s = s0 + ((DATA.end - s0) * n) / (N - 1); const pt = DATA.pts.find(([ps]) => ps >= s) || DATA.pts[DATA.pts.length - 1];
    const last = n === N - 1;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), new THREE.MeshStandardMaterial({ color: 0xff7a1f, roughness: 0.35, emissive: last ? 0x7a3200 : 0x000000 }));
    ball.position.copy(along(s, last ? 18 / 12 : pt[1])); ball.castShadow = true; scene.add(ball); balls.push(ball.position.clone());
  }
  // where the lowest shot comes down (?land=<distance along the shot, ft>): a small paint mark on the ground
  const LAND = +(q.get('land') || 0);
  if (LAND) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), new THREE.MeshBasicMaterial({ color: 0xff7a1f })); m.rotation.x = -Math.PI / 2; m.position.copy(along(LAND, 0.03)); scene.add(m); }
  // measuring line on the ground (?meas=x0,z,x1): square to the beam, 1 ft ticks (longer every 5 ft)
  if (q.get('meas')) {
    const [x0, mz, x1] = q.get('meas')!.split(',').map(Number); const ink = new THREE.MeshBasicMaterial({ color: 0xf2eee6 });
    const bar = (w: number, d: number, x: number, z: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), ink); b.position.set(x, 0.04, z); scene.add(b); };
    bar(x1 - x0, 0.07, (x0 + x1) / 2, mz);
    for (let k = 0; k <= Math.floor(x1 - x0 + 1e-6); k++) { const L = k % 5 === 0 ? 0.9 : 0.45; bar(0.06, L, x0 + k, mz); }
    bar(0.06, 0.9, x1, mz);
  }
  const kit = await loadAvatars();
  const still = { speed: 0, act: 'move', actT: 0, lean: 0 } as any;
  const sh: any = kit.make(+(q.get('ph') || 6.2), 0x161616); sh.group.visible = true; sh.group.rotation.y = q.get('sry') ? +q.get('sry')! : -Math.PI / 2 - ANG;
  for (let k = 0; k < +(q.get('fr') || 60); k++) sh.update(0.1, { ...still, pose: 'stand', pitch: +(q.get('arm') || 0.4) });
  (sh.muzzle.parent as THREE.Object3D).rotation.set(0, Math.PI / 2, (DATA.angle * Math.PI) / 180, 'YZX');
  scene.add(sh.group); sh.group.updateMatrixWorld(true);
  const m = sh.muzzle.getWorldPosition(new THREE.Vector3()); sh.group.position.x += SX - m.x; sh.group.position.z += SZ - m.z;
  // player lying behind the cake, parallel to the beams, 16 in tall in gear
  const pr = kit.make(5.8, 0x161616); pr.group.visible = true; pr.group.rotation.y = +(q.get('pry') || 0);
  for (let k = 0; k < 40; k++) pr.update(0.1, { ...still, pose: 'prone', pitch: 0 });
  pr.group.scale.y = (18 / 12) / 1.017; scene.add(pr.group);
  const box = () => { pr.group.updateMatrixWorld(true); const bb = new THREE.Box3(); pr.group.traverse((o: any) => { if (o.isSkinnedMesh) { o.skeleton.update(); const v = new THREE.Vector3(); const pos = o.geometry.attributes.position; for (let i = 0; i < pos.count; i += 3) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); bb.expandByPoint(v); } } }); return bb; };
  let bb = box(); pr.group.position.x += 16.4 - bb.min.x; pr.group.position.z += 0 - (bb.min.z + bb.max.z) / 2; // behind the middle of the two beams
  bb = box(); console.log('prone box', JSON.stringify(bb));
  for (const g of [sh.group, pr.group]) g.traverse((o: any) => { if (o.isMesh) { o.material = new THREE.MeshStandardMaterial({ color: parseInt((q.get('men') || 'ffd400,f2eee6').split(',')[g === sh.group ? 0 : 1], 16), roughness: 0.6, flatShading: true }); o.castShadow = true; } });
  const cam = new THREE.PerspectiveCamera(+(q.get('fov') || 34), W / H, 0.5, 600);
  const P = (q.get('cam') || '-7,11,-7').split(',').map(Number); cam.position.set(P[0], P[1], P[2]);
  const L = (q.get('look') || '16,1.5,10').split(',').map(Number); cam.lookAt(L[0], L[1], L[2]);
  r.render(scene, cam);
  const pj = (v: THREE.Vector3) => { const p = v.clone().project(cam); return [+((p.x + 1) / 2).toFixed(4), +((1 - p.y) / 2).toFixed(4)]; };
  const bb2 = box(); const pc = bb2.getCenter(new THREE.Vector3()); sh.group.updateMatrixWorld(true); const mw = sh.muzzle.getWorldPosition(new THREE.Vector3());
  const near = DATA.pts.reduce((a, b) => (Math.abs(b[0] - 20.9) < Math.abs(a[0] - 20.9) ? b : a));
  console.log('PROJ ' + JSON.stringify({ muzzle: pj(mw), feet: pj(new THREE.Vector3(mw.x, 0, mw.z)), player: pj(new THREE.Vector3(pc.x, 1.33, pc.z)), overBall: pj(along(near[0], near[1])), lastBall: pj(balls[balls.length - 1]), firstBalls: balls.map(pj), land: pj(along(LAND, 0)),
    cakeTop: pj(new THREE.Vector3(18.5, 3.83, 7.48)), beamTop: pj(new THREE.Vector3(15, 2.5, -6)), deadMid: pj(new THREE.Vector3(30, 0, -8)), beamEnd: pj(new THREE.Vector3(13.85, 0, 10)) }));
  (window as any).done = true; console.log('muzzle', m.y.toFixed(2), JSON.stringify(m), JSON.stringify(sh.group.position));
})();
