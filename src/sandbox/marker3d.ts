// The Play player before the animated one loads: the still figure, split so the marker aims and the waist leans.
import * as THREE from 'three';
import { MUZZLE, STANCE, SUIT, TEAM_BLUE, makeFigure, markerGeometry } from '../lib/figure3d.ts';

export type PlayPose = 'stand' | 'crouch' | 'prone';

/** A paintball marker pointing along +x, held at its grip. Has a 'muzzle' point at the barrel tip. */
export function makeMarker(color = TEAM_BLUE): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(markerGeometry(new THREE.Color(color)), SUIT), muzzlePoint());
  return g;
}

function muzzlePoint(): THREE.Object3D {
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(...MUZZLE);
  return muzzle;
}

export interface PlayBody {
  group: THREE.Group;
  /** Turns with the aim (up and down). */
  gun: THREE.Group;
  /** Everything above the waist (chest, arms, head, and marker); leaning tips this, the legs stay planted. */
  upper: THREE.Group;
  /** Height of the waist above the ground, in feet. */
  waist: number;
  muzzle: THREE.Object3D;
}

export function makePlayBody(h: number, pose: PlayPose): PlayBody {
  const stance = pose === 'stand' ? 'standing' : pose;
  const group = makeFigure(h, stance);
  const hit = group.getObjectByName('hit') as THREE.Mesh | undefined;
  if (hit) {
    hit.removeFromParent();
    hit.geometry.dispose();
  }
  const s = h / 6;
  const marker = group.getObjectByName('marker')!;
  const gun = new THREE.Group();
  gun.position.copy(marker.position);
  marker.position.set(0, 0, 0);
  const muzzle = muzzlePoint();
  muzzle.position.multiplyScalar(s);
  gun.add(marker, muzzle);
  // Split at the waist so a lean bends the upper body and the legs stay put.
  const upper = new THREE.Group();
  const waist = STANCE[stance].hips[1] * s;
  upper.position.set(STANCE[stance].hips[0] * s, waist, 0);
  for (const o of [group.getObjectByName('upper')!, gun]) {
    o.position.sub(upper.position);
    upper.add(o);
  }
  group.add(upper);
  // No shadow from the player, so moving never redraws the shadow map.
  group.traverse((o) => ((o as THREE.Mesh).castShadow = false));
  group.rotation.order = 'YXZ';
  group.visible = false;
  return { group, gun, upper, waist, muzzle };
}

export function disposePlayBody(b: PlayBody) {
  b.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
  });
}

/** The marker you see in the lower right when looking through the player's eyes. Add it to the camera. */
export function makeViewMarker(): { group: THREE.Group; muzzle: THREE.Object3D } {
  const group = new THREE.Group();
  const m = makeMarker();
  // Pointing straight ahead (-z for a camera), low and to the right.
  m.rotation.y = Math.PI / 2;
  m.position.set(0.5, -0.46, -1.2);
  m.scale.setScalar(0.42);
  group.add(m);
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.castShadow = false;
    mesh.renderOrder = 20;
  });
  group.visible = false;
  return { group, muzzle: m.getObjectByName('muzzle')! };
}
