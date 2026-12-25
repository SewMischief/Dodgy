// The Play player before the animated one loads: the still figure, split so the marker aims and the waist leans.
import * as THREE from 'three';
import { HOLD, MUZZLE, STANCE, SUIT, TEAM_BLUE, VIEW_ELBOWS, makeFigure, markerGeometry, podGeometry, viewArmsGeometry } from '../lib/figure3d.ts';

import type { Hold } from './viewHold.ts';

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

/** How big the marker is drawn in your own hands, so it doesn't fill the screen. */
const VIEW_SCALE = 0.42;

/** Your left hand's trip up to the pod: it swings at the elbow, and the arm reaches out longer. */
const [ELBOW] = VIEW_ELBOWS;
const POD_GRIP = new THREE.Vector3(0.04, 1.05, 0);
/** The pod's lid from the middle of that hand, so it ends up on the loader. */
const IN_HAND = new THREE.Vector3(0.06, -0.27, 0);
const ARM = HOLD[0].clone().sub(ELBOW);
const REACH = POD_GRIP.clone().sub(ELBOW);
const SWING = new THREE.Quaternion().setFromUnitVectors(ARM.clone().normalize(), REACH.clone().normalize());

/** The marker and arms you see in the lower right when looking through the player's eyes. Add it to the camera. */
export function makeViewMarker(): { group: THREE.Group; muzzle: THREE.Object3D; hold: (h: Hold) => void } {
  const group = new THREE.Group();
  const m = makeMarker();
  const team = new THREE.Color(TEAM_BLUE);
  const [left, right] = viewArmsGeometry(team).map((g) => new THREE.Mesh(g, SUIT));
  // The pod you pour in, over the loader, with your left hand around it.
  const pod = new THREE.Mesh(podGeometry(team), SUIT);
  m.add(left, right, pod);
  // Pointing straight ahead (-z for a camera).
  m.rotation.order = 'YXZ';
  m.rotation.y = Math.PI / 2;
  // Drawn at half size and half as far: it looks the same, and never pokes into the bunker you're up against.
  const near = new THREE.Group();
  near.scale.setScalar(0.5);
  near.add(m);
  // Paint starts where the barrel really ends, on the same line from your eye as the one you see.
  const muzzle = m.getObjectByName('muzzle')!;
  const real = new THREE.Object3D();
  group.add(near, real);
  const hold = (h: Hold) => {
    m.position.set(h.x, h.y, -h.z);
    m.rotation.z = h.tip;
    pod.visible = h.load > 0.15;
    left.quaternion.identity().slerp(SWING, h.load);
    left.scale.setScalar(1 + (REACH.length() / ARM.length() - 1) * h.load);
    left.position.copy(ELBOW).multiplyScalar(-left.scale.x).applyQuaternion(left.quaternion).add(ELBOW);
    pod.position.copy(HOLD[0]).multiplyScalar(left.scale.x).applyQuaternion(left.quaternion).add(left.position).add(IN_HAND);
    real.position.copy(muzzle.position).multiplyScalar(VIEW_SCALE).applyEuler(m.rotation).add(m.position);
  };
  m.scale.setScalar(VIEW_SCALE);
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.castShadow = false;
    mesh.renderOrder = 20;
  });
  group.visible = false;
  return { group, muzzle: real, hold };
}
