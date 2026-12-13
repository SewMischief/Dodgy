// Play mode physics on Rapier (free, MIT). Loaded only when Play opens, so the rest of Dodgy stays light.
// World units are feet, the same as the 3D scene: x along the field's length, z across, y up.
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import type { PlayPose } from './marker3d';

/** Player body sizes per pose: capsule half length and radius, in feet. Standing and crouched stand up; prone lies along the way you face. */
const CAPSULE: Record<PlayPose, { hh: number; r: number }> = {
  stand: { hh: 2.0, r: 0.85 },
  crouch: { hh: 1.15, r: 0.85 },
  prone: { hh: 2.4, r: 0.55 },
};
/** Turns the lying capsule (along local x) to point where you face. */
const LIE = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 };
const GAP = 0.06;

export interface Physics {
  /** Moves the player by (dx, dz) feet, sliding along bunkers. Returns how far they really went. */
  move(dx: number, dz: number): { x: number; z: number };
  /** Puts the player somewhere directly (spawn, start box, map tap). */
  place(x: number, z: number): void;
  setPose(p: PlayPose): void;
  /** Points a lying body where you face (yaw as in the camera). Skipped when turning would push into a bunker. */
  face(yaw: number): void;
  position(): { x: number; z: number };
  /** First thing a segment hits (bunker, wall, or target), ignoring the player. */
  cast(from: THREE.Vector3, dir: THREE.Vector3, len: number): null | { dist: number; target: number };
  /** Targets as solid discs (an upright cylinder of radius r around height y) the player can't run through and balls can hit. */
  setTargets(list: Array<{ x: number; z: number; y: number }>, r: number): void;
  /** The field: bunkers were added, removed, moved, or pushed. Brings the solid shapes in line with the meshes. */
  syncBunkers(bunkers: THREE.Mesh[]): void;
  dispose(): void;
}

let ready: Promise<void> | null = null;
export function loadPhysics(): Promise<void> {
  if (!ready) ready = RAPIER.init();
  return ready;
}

/**
 * Builds the world from the field's bunker meshes (their real shapes), the two start boxes, and the side nets.
 * Call loadPhysics() first.
 */
export function makePhysics(bunkers: THREE.Mesh[], startBoxes: Array<{ x: number; z: number; hx: number; hy: number; hz: number }>, at: { x: number; z: number }, pose: PlayPose): Physics {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const v = new THREE.Vector3();
  // Each bunker's real shape in its own frame (scale and flip baked in), placed and turned like its mesh,
  // so a moved or pushed bunker only needs a new position.
  const shapes = new Map<THREE.Mesh, { col: RAPIER.Collider; geo: THREE.BufferGeometry; sz: number }>();
  const addBunker = (m: THREE.Mesh) => {
    const g = m.geometry;
    const pos = g.attributes.position;
    const verts = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).multiply(m.scale);
      verts[i * 3] = v.x;
      verts[i * 3 + 1] = v.y;
      verts[i * 3 + 2] = v.z;
    }
    let idx: Uint32Array;
    if (g.index) idx = new Uint32Array(g.index.array);
    else {
      idx = new Uint32Array(pos.count);
      for (let i = 0; i < pos.count; i++) idx[i] = i;
    }
    const col = world.createCollider(RAPIER.ColliderDesc.trimesh(verts, idx));
    shapes.set(m, { col, geo: g, sz: m.scale.z });
    placeBunker(m);
  };
  const placeBunker = (m: THREE.Mesh) => {
    const sh = shapes.get(m);
    if (!sh) return;
    sh.col.setTranslation({ x: m.position.x, y: m.position.y, z: m.position.z });
    sh.col.setRotation({ x: m.quaternion.x, y: m.quaternion.y, z: m.quaternion.z, w: m.quaternion.w });
  };
  for (const m of bunkers) addBunker(m);
  for (const b of startBoxes) world.createCollider(RAPIER.ColliderDesc.cuboid(b.hx, b.hy, b.hz).setTranslation(b.x, b.hy, b.z));
  // Nets just outside the field's edges.
  const L = FIELD_LENGTH / 2;
  const W = FIELD_WIDTH / 2;
  for (const [x, z, hx, hz] of [
    [-L - 1, 0, 1, W + 2],
    [L + 1, 0, 1, W + 2],
    [0, -W - 1, L + 2, 1],
    [0, W + 1, L + 2, 1],
  ]) world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 10, hz).setTranslation(x, 10, z));

  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, 0, at.z));
  const makeCol = (p: PlayPose) => {
    const c = CAPSULE[p];
    const d = RAPIER.ColliderDesc.capsule(c.hh, c.r);
    if (p === 'prone') d.setTranslation(0, c.r + GAP, 0).setRotation(LIE);
    else d.setTranslation(0, c.hh + c.r + GAP, 0);
    return world.createCollider(d, body);
  };
  let col = makeCol(pose);
  let lying = pose === 'prone';
  let yawNow = 0;
  const cc = world.createCharacterController(0.04);
  cc.setSlideEnabled(true);
  cc.setUp({ x: 0, y: 1, z: 0 });
  // Bunkers are walls, never stairs.
  cc.disableAutostep();
  cc.disableSnapToGround();

  let targetCols: RAPIER.Collider[] = [];
  const targetIndex = new Map<number, number>();
  world.step();

  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  return {
    move(dx, dz) {
      cc.computeColliderMovement(col, { x: dx, y: 0, z: dz });
      const mv = cc.computedMovement();
      const t = body.translation();
      body.setTranslation({ x: t.x + mv.x, y: 0, z: t.z + mv.z }, true);
      world.step();
      return { x: mv.x, z: mv.z };
    },
    place(x, z) {
      body.setTranslation({ x, y: 0, z }, true);
      world.step();
      // Nudge out of anything we landed in.
      cc.computeColliderMovement(col, { x: 0, y: 0, z: 0 });
      const mv = cc.computedMovement();
      body.setTranslation({ x: x + mv.x, y: 0, z: z + mv.z }, true);
      world.step();
    },
    setPose(p) {
      world.removeCollider(col, false);
      col = makeCol(p);
      lying = p === 'prone';
      yawNow = NaN;
      if (!lying) body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      world.step();
    },
    face(yaw) {
      if (!lying || Math.abs(yaw - yawNow) < 0.01) return;
      // The lying body's length (local x) should point forward: (-sin yaw, -cos yaw) on the ground.
      const a = (yaw + Math.PI / 2) / 2;
      const q = { x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) };
      const t = body.translation();
      const c = CAPSULE.prone;
      // Rotation of the collider in the world = body turn × lying turn.
      const wq = { x: q.w * LIE.x + q.y * LIE.z, y: q.y * LIE.w, z: q.w * LIE.z - q.y * LIE.x, w: q.w * LIE.w };
      let blocked = false;
      world.intersectionsWithShape({ x: t.x, y: c.r + GAP, z: t.z }, wq, new RAPIER.Capsule(c.hh, c.r), () => {
        blocked = true;
        return false;
      }, undefined, undefined, col, body);
      if (blocked) return;
      yawNow = yaw;
      body.setRotation(q, true);
      world.step();
    },
    position() {
      const t = body.translation();
      return { x: t.x, z: t.z };
    },
    cast(from, dir, len) {
      ray.origin = { x: from.x, y: from.y, z: from.z };
      ray.dir = { x: dir.x, y: dir.y, z: dir.z };
      const hit = world.castRay(ray, len, true, undefined, undefined, col, body);
      if (!hit) return null;
      return { dist: hit.timeOfImpact, target: targetIndex.get(hit.collider.handle) ?? -1 };
    },
    setTargets(list, r) {
      for (const c of targetCols) world.removeCollider(c, false);
      targetCols = [];
      targetIndex.clear();
      list.forEach((t, i) => {
        const c = world.createCollider(RAPIER.ColliderDesc.cylinder(r, r).setTranslation(t.x, t.y, t.z));
        targetCols.push(c);
        targetIndex.set(c.handle, i);
      });
      world.step();
    },
    syncBunkers(list) {
      const keep = new Set(list);
      for (const [m, sh] of shapes) {
        if (keep.has(m) && sh.geo === m.geometry && sh.sz === m.scale.z) continue;
        world.removeCollider(sh.col, false);
        shapes.delete(m);
      }
      for (const m of list) {
        if (shapes.has(m)) placeBunker(m);
        else addBunker(m);
      }
      world.step();
    },
    dispose() {
      world.free();
    },
  };
}
