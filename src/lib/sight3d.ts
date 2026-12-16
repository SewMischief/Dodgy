import * as THREE from 'three';
import { toWorld } from './scene3d';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { beamReach, type Opp, type SightBlocker } from './sight';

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
   * their eyes; `white` draws it in one color for the Simple look.
   */
  set: (list: Array<Opp & { eye: number }>, ground: HTMLCanvasElement, beam?: { alpha: number; blockers: SightBlocker[]; white: boolean } | null) => void;
  dispose: () => void;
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
  // Shared by every post; only the colored parts get their own material.
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.18, 1, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const bandGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10);
  const lampGeo = new THREE.SphereGeometry(0.42, 16, 12);
  const noseGeo = new THREE.ConeGeometry(0.28, 0.9, 12);
  const ringGeo = new THREE.RingGeometry(0.8, 1.15, 28);
  const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

  /**
   * One opp's beam: a fan of rays across their view width, each running level to the first bunker as tall as
   * their eyes (or the net). Up and down it opens as their round view cone does, cut off by the ground and kept
   * under 2 ft above their eyes so it doesn't fill the sky. It fades out toward its end; its sides are walls,
   * so standing inside it tints the view a little (you're in their sight).
   */
  const BEAM_STEPS = 10;
  const addBeam = (w: Opp & { eye: number }, alpha: number, blockers: SightBlocker[], white: boolean) => {
    const half = (Math.min(w.width, 170) / 2) * (Math.PI / 180);
    const n = Math.max(8, Math.round(w.width / 2));
    const top = w.eye + 2;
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
      const phi = Math.acos(Math.min(1, Math.cos(half) / Math.max(1e-6, Math.cos(th))));
      const t = Math.tan(phi);
      for (let j = 0; j <= BEAM_STEPS; j++) {
        const r = (reach * j) / BEAM_STEPS;
        const x = p0.x + Math.cos(a) * r;
        const z = p0.z + Math.sin(a) * r;
        // Fades out toward its end, like a flashlight beam, so it never walls off the view.
        const f = alpha * (1 - 0.5 * (j / BEAM_STEPS));
        pos.push(x, Math.min(top, w.eye + r * t), z, x, Math.max(0.04, w.eye - r * t), z);
        rgba.push(col.r, col.g, col.b, f, col.r, col.g, col.b, f);
      }
    }
    const quad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < BEAM_STEPS; j++)
        for (const k of [0, 1]) quad(at(i, j, k), at(i + 1, j, k), at(i + 1, j + 1, k), at(i, j + 1, k));
    // The two sides (the far end stays open: the beam just fades out there).
    for (const i of [0, n]) for (let j = 0; j < BEAM_STEPS; j++) quad(at(i, j, 0), at(i, j + 1, 0), at(i, j + 1, 1), at(i, j, 1));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, beamMat);
    mesh.renderOrder = 3;
    group.add(mesh);
    made.push(mesh);
  };

  const clear = () => {
    for (const o of made) {
      group.remove(o);
      o.traverse((c) => {
        const mat = (c as THREE.Mesh).material as THREE.Material | undefined;
        if (mat && mat !== poleMat && mat !== beamMat) mat.dispose();
        // Beams have their own shapes; the posts share theirs.
        if (mat === beamMat) (c as THREE.Mesh).geometry.dispose();
      });
    }
    made.length = 0;
  };

  const set: Sight3d['set'] = (list, ground, beam) => {
    clear();
    if (beam && beam.alpha > 0) for (const w of list) if (w.on) addBeam(w, beam.alpha, beam.blockers, beam.white);
    if (!groundTex || groundTex.image !== ground) {
      groundTex?.dispose();
      groundTex = new THREE.CanvasTexture(ground);
      groundTex.colorSpace = THREE.SRGBColorSpace;
      groundTex.anisotropy = 4;
      groundMat.map = groundTex;
      groundMat.needsUpdate = true;
    }
    groundTex.needsUpdate = true;
    groundMesh.visible = list.some((w) => w.on);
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
      group.add(post);
      made.push(post);
    }
  };

  return {
    set,
    dispose: () => {
      clear();
      groundTex?.dispose();
      for (const x of [groundMat, beamMat, groundGeo, poleGeo, poleMat, bandGeo, lampGeo, noseGeo, ringGeo]) x.dispose();
      scene.remove(group);
    },
  };
}
