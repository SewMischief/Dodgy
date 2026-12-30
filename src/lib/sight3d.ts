import { uiFont } from './font';
import * as THREE from 'three';
import { toWorld } from './scene3d';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { STD_PAINT, laneFlight, type LanePoint } from '../physics/lanes';
import { fogSheets, zoneMaterial } from './fogGround';
import { beamReach, inPost, seenState, type Opp, type SeenState, type SightBlocker } from './sight';

/**
 * Opps in 3D: each one is a small lighthouse post at their spot (lamp at eye height, a nose showing which way
 * they look), and what they see lies on the field as a painted picture (sightPaint.ts), the same math as the
 * minimap. Always daylight (Goldy): no lights are added, so it costs one extra draw on the ground and a few
 * small meshes per opp, redrawn only when something changes.
 */
export interface Sight3d {
  /**
   * `ground` is the painted picture of what they see, laid on the field. `beam` also draws each lit opp's view
   * in the air as a see-through beam from their eyes (alpha = how see-through), stopped by bunkers as tall as
   * their eyes; `white` draws it in one color for the Simple look. With `zone`, `ground` is paintZone's picture instead,
   * shown as low black fog where they could see you, or as lit ground where they couldn't.
   */
  set: (list: Array<Opp & { eye: number }>, ground: HTMLCanvasElement, opts: { blockers: SightBlocker[]; beam: number; white: boolean; paint?: number; zone?: 'fog' | 'lit' }) => void;
  /** The fog or lit look's picture (paintZone) was painted again: show it. */
  zoneChanged: () => void;
  /**
   * Where the player is (field feet, eyes `head` feet up), or null for nobody. Each opp's floating marker then
   * shows whether they can see (and so shoot) them. Cheap: call it only when the player moved.
   */
  setPlayer: (p: { x: number; y: number; head: number } | null) => void;
  /** Call before each picture: a post the camera is in isn't drawn ("+ Opp here" puts one right where you stand). */
  lookFrom: (cam: THREE.Vector3) => void;
  dispose: () => void;
}

/** The floating marker's look for each answer: an eye (sees you), a half eye (only your head), a closed eye (hidden). */
const SEEN_LOOK: Record<SeenState, { bg: string; text: string }> = {
  seen: { bg: '#e5342b', text: 'SEES YOU' },
  head: { bg: '#f5a524', text: 'HEAD' },
  hidden: { bg: '#2f9e44', text: 'HIDDEN' },
};

function seenTexture(state: SeenState): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const x = c.getContext('2d')!;
  const L = SEEN_LOOK[state];
  x.fillStyle = L.bg;
  x.beginPath();
  x.roundRect(4, 4, 248, 72, 36);
  x.fill();
  x.lineWidth = 6;
  x.strokeStyle = '#ffffff';
  x.stroke();
  // Pointer down to the opp.
  x.beginPath();
  x.moveTo(112, 74);
  x.lineTo(128, 94);
  x.lineTo(144, 74);
  x.fillStyle = L.bg;
  x.fill();
  // Eye icon: open, half, or shut.
  x.strokeStyle = '#fff';
  x.lineWidth = 6;
  x.beginPath();
  if (state === 'hidden') {
    x.moveTo(26, 40);
    x.quadraticCurveTo(52, 62, 78, 40);
  } else {
    x.moveTo(24, 40);
    x.quadraticCurveTo(52, 10, 80, 40);
    x.quadraticCurveTo(52, 70, 24, 40);
  }
  x.stroke();
  if (state !== 'hidden') {
    x.fillStyle = '#fff';
    x.beginPath();
    x.arc(52, 40, state === 'head' ? 7 : 11, 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = '#fff';
  x.font = `800 30px ${uiFont()}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(L.text, 166, 42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeSight3d(scene: THREE.Scene): Sight3d {
  const group = new THREE.Group();
  group.name = 'opps';
  scene.add(group);
  const made: THREE.Object3D[] = [];
  // Unlit, so it reads the same in every theme's light.
  let groundTex: THREE.CanvasTexture | null = null;
  const groundMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, toneMapped: false });
  const groundGeo = new THREE.PlaneGeometry(FIELD_LENGTH, FIELD_WIDTH);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = 0.05;
  groundMesh.renderOrder = 2;
  groundMesh.visible = false;
  group.add(groundMesh);
  // The fog and lit looks, made the first time one is picked.
  let zone: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; tex: THREE.CanvasTexture } | null = null;
  const showZone = (pic: HTMLCanvasElement, lit: boolean) => {
    if (!zone) {
      const tex = new THREE.CanvasTexture(pic);
      tex.anisotropy = 4;
      const mat = zoneMaterial();
      mat.uniforms.map.value = tex;
      const mesh = new THREE.Mesh(fogSheets(), mat);
      mesh.position.y = 0.05;
      mesh.renderOrder = 2;
      group.add(mesh);
      zone = { mesh, mat, tex };
    }
    zone.tex.needsUpdate = true;
    zone.mat.uniforms.lit.value = lit ? 1 : 0;
    zone.mesh.geometry.setDrawRange(0, lit ? 6 : Infinity); // lit ground needs only the bottom sheet
  };
  // Shared by every post; only the colored parts get their own material.
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.18, 1, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const bandGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10);
  const lampGeo = new THREE.SphereGeometry(0.42, 16, 12);
  const noseGeo = new THREE.ConeGeometry(0.28, 0.9, 12);
  const ringGeo = new THREE.RingGeometry(0.8, 1.15, 28);
  const arcMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, toneMapped: false });
  const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

  /**
   * One opp's beam: a fan of rays across their view width, each running level to the first bunker as tall as
   * their eyes (or the net). Up and down it opens as their round view cone does, cut off by the ground; its top follows a
   * real paintball shot arc, drawn as a white line. Even strength all the way; its sides are walls,
   * so standing inside it tints the view a little (you're in their sight).
   */
  const BEAM_STEPS = 10;
  const addBeam = (w: Opp & { eye: number }, alpha: number, blockers: SightBlocker[], white: boolean, paint: number) => {
    const half = (Math.min(w.width, 170) / 2) * (Math.PI / 180);
    const n = Math.max(8, Math.round(w.width / 2));
    // The top follows a real paintball shot (Goldy): the lane arc of the Shot card's paint, from their gun at eye height to
    // a player's body (3 ft up) where the beam ends, the same one the lanes use. Out of reach: level at eye height.
    const BODY = 3;
    const arcAt = (path: LanePoint[] | null, f: number) => {
      if (!path) return w.eye;
      let k = 1;
      while (k < path.length - 1 && path[k].f < f) k++;
      const p = path[k - 1], q = path[k];
      return p.y + ((q.y - p.y) * (f - p.f)) / Math.max(1e-6, q.f - p.f);
    };
    const lines: number[][] = [];
    const lineAt = new Set([0, Math.round(n / 2), n]);
    const col = new THREE.Color(white ? '#ffffff' : w.color);
    const pos: number[] = [];
    const rgba: number[] = [];
    const idx: number[] = [];
    // Grid of points: ray i, step j, upper (0) and lower (1) surface.
    const at = (i: number, j: number, k: number) => (i * (BEAM_STEPS + 1) + j) * 2 + k;
    const p0 = toWorld(w.x, w.y);
    for (let i = 0; i <= n; i++) {
      const th = -half + (2 * half * i) / n;
      const a = (w.dir * Math.PI) / 180 + th;
      const reach = beamReach(w, (a * 180) / Math.PI, w.eye, blockers);
      // Arc shapes come from 5 ft distance steps (stretched to fit), so a handful of flights covers every ray
      // and they're kept between changes: turning an opp costs nothing new.
      const path = reach > 1 ? laneFlight(Math.max(5, Math.round(reach / 5) * 5), w.eye, BODY, paint)?.path ?? null : null;
      const line: number[] = [];
      for (let j = 0; j <= BEAM_STEPS; j++) {
        const r = (reach * j) / BEAM_STEPS;
        const x = p0.x + Math.cos(a) * r;
        const z = p0.z + Math.sin(a) * r;
        // Even all the way out: near or far doesn't change what they see (Goldy).
        const f = alpha;
        // They look down freely, so the beam reaches the ground everywhere (near or far doesn't matter).
        const low = 0.04;
        const high = Math.max(low, arcAt(path, j / BEAM_STEPS));
        pos.push(x, high, z, x, low, z);
        line.push(x, high, z);
        rgba.push(col.r, col.g, col.b, f, col.r, col.g, col.b, f);
      }
      if (lineAt.has(i)) lines.push(line);
    }
    const quad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < BEAM_STEPS; j++)
        for (const k of [0, 1]) quad(at(i, j, k), at(i + 1, j, k), at(i + 1, j + 1, k), at(i, j + 1, k));
    // The two sides (the far end stays open).
    for (const i of [0, n]) for (let j = 0; j < BEAM_STEPS; j++) quad(at(i, j, 0), at(i, j + 1, 0), at(i, j + 1, 1), at(i, j, 1));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, beamMat);
    mesh.renderOrder = 3;
    group.add(mesh);
    made.push(mesh);
    // White shot arcs along the top: down the middle and both edges, so what they can reach in 3D is easy to see.
    for (const l of lines) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(l, 3));
      const arc = new THREE.Line(g, arcMat);
      arc.renderOrder = 4;
      group.add(arc);
      made.push(arc);
    }
  };

  const clear = () => {
    for (const o of made) {
      group.remove(o);
      o.traverse((c) => {
        const mat = (c as THREE.Mesh).material as THREE.Material | undefined;
        if (mat && mat !== poleMat && mat !== beamMat && mat !== arcMat && !(c as THREE.Sprite).isSprite) mat.dispose();
        // Beams and arcs have their own shapes; the posts share theirs.
        if (mat === beamMat || mat === arcMat) (c as THREE.Mesh).geometry.dispose();
      });
    }
    made.length = 0;
  };

  // "Can they see you?" markers: one shared material per answer; each lit opp's sprite swaps between them.
  const seenMats = Object.fromEntries((['seen', 'head', 'hidden'] as SeenState[]).map((k) => [k, new THREE.SpriteMaterial({ map: seenTexture(k), depthTest: false, transparent: true, toneMapped: false })])) as Record<SeenState, THREE.SpriteMaterial>;
  let markers: Array<{ w: Opp & { eye: number }; sprite: THREE.Sprite }> = [];
  let posts: Array<{ eye: number; post: THREE.Group }> = [];
  let lastBlockers: SightBlocker[] = [];
  let player: { x: number; y: number; head: number } | null = null;
  const judge = () => {
    for (const m of markers) {
      m.sprite.visible = !!player;
      if (player) m.sprite.material = seenMats[seenState(m.w, m.w.eye, lastBlockers, player.x, player.y, player.head)];
    }
  };

  const set: Sight3d['set'] = (list, ground, opts) => {
    clear();
    markers = [];
    posts = [];
    lastBlockers = opts.blockers;
    if (opts.beam > 0) for (const w of list) if (w.on) addBeam(w, opts.beam, opts.blockers, opts.white, opts.paint ?? STD_PAINT);
    const on = list.some((w) => w.on);
    if (opts.zone) showZone(ground, opts.zone === 'lit');
    else if (!groundTex || groundTex.image !== ground) {
      groundTex?.dispose();
      groundTex = new THREE.CanvasTexture(ground);
      groundTex.colorSpace = THREE.SRGBColorSpace;
      groundTex.anisotropy = 4;
      groundMat.map = groundTex;
      groundMat.needsUpdate = true;
    }
    if (groundTex && !opts.zone) groundTex.needsUpdate = true;
    groundMesh.visible = on && !opts.zone;
    if (zone) zone.mesh.visible = on && !!opts.zone;
    for (const w of list) {
      const p = toWorld(w.x, w.y);
      const color = new THREE.Color(w.color);
      const a = (w.dir * Math.PI) / 180;
      const post = new THREE.Group();
      post.position.set(p.x, 0, p.z);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.scale.y = w.eye;
      pole.position.y = w.eye / 2;
      const band = new THREE.Mesh(bandGeo, new THREE.MeshBasicMaterial({ color }));
      band.position.y = w.eye * 0.55;
      const lamp = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: w.on ? 0xffffff : color }));
      lamp.position.y = w.eye;
      // Field +x is world +x and field +y is world +z (see toWorld), so the nose turns by -dir.
      const nose = new THREE.Mesh(noseGeo, new THREE.MeshBasicMaterial({ color }));
      nose.rotation.z = -Math.PI / 2;
      nose.position.x = 0.6;
      const noseHolder = new THREE.Group();
      noseHolder.position.y = w.eye;
      noseHolder.rotation.y = -a;
      noseHolder.add(nose);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      post.add(pole, band, lamp, noseHolder, ring);
      if (w.on) {
        const sprite = new THREE.Sprite(seenMats.hidden);
        sprite.position.y = w.eye + 2.4;
        sprite.scale.set(4.8, 1.8, 1);
        sprite.renderOrder = 12;
        post.add(sprite);
        markers.push({ w, sprite });
      }
      group.add(post);
      made.push(post);
      posts.push({ eye: w.eye, post });
    }
  };

  return {
    set: (list, ground, opts) => {
      set(list, ground, opts);
      judge();
    },
    zoneChanged: () => {
      if (zone) zone.tex.needsUpdate = true;
    },
    setPlayer: (p) => {
      player = p;
      judge();
    },
    lookFrom: (cam) => {
      for (const { eye, post } of posts) post.visible = !inPost(eye, Math.hypot(cam.x - post.position.x, cam.z - post.position.z), cam.y);
    },
    dispose: () => {
      clear();
      groundTex?.dispose();
      zone?.tex.dispose();
      zone?.mat.dispose();
      zone?.mesh.geometry.dispose();
      for (const m of Object.values(seenMats)) {
        m.map?.dispose();
        m.dispose();
      }
      for (const x of [groundMat, beamMat, arcMat, groundGeo, poleGeo, poleMat, bandGeo, lampGeo, noseGeo, ringGeo]) x.dispose();
      scene.remove(group);
    },
  };
}
