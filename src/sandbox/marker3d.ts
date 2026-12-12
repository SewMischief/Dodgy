// The Play player: the simple figure plus a chunky cartoon paintball marker in their hands.
import * as THREE from 'three';
import { FIGURE_LEGS, makeFigure } from '../lib/figure3d';

export type PlayPose = 'stand' | 'crouch' | 'prone';

const BODY = new THREE.MeshStandardMaterial({ color: 0x2f7de1, roughness: 0.45 });
const DARK = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.6 });
const HOPPER = new THREE.MeshStandardMaterial({ color: 0xffd21f, roughness: 0.35 });
const TANK = new THREE.MeshStandardMaterial({ color: 0xc9d1d8, roughness: 0.3, metalness: 0.4 });

/** A cartoon marker about 2 ft long, pointing along +x. Has a 'muzzle' point at the barrel tip. */
export function makeMarker(): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  // Body
  add(new THREE.BoxGeometry(0.8, 0.32, 0.18), BODY, 0, 0, 0);
  // Barrel, along +x
  const barrel = add(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 10), DARK, 0.85, 0.05, 0);
  barrel.rotation.z = -Math.PI / 2;
  // Fat cartoon tip
  const tip = add(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 10), BODY, 1.33, 0.05, 0);
  tip.rotation.z = -Math.PI / 2;
  // Hopper (the ball bucket on top)
  const hop = add(new THREE.SphereGeometry(0.26, 14, 10), HOPPER, 0.05, 0.42, 0);
  hop.scale.set(1.3, 1, 0.85);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8), DARK, 0.1, 0.2, 0);
  // Air tank out the back
  const tank = add(new THREE.CylinderGeometry(0.13, 0.13, 0.7, 12), TANK, -0.72, -0.04, 0);
  tank.rotation.z = Math.PI / 2;
  // Grip and trigger guard
  const grip = add(new THREE.BoxGeometry(0.12, 0.34, 0.14), DARK, -0.12, -0.28, 0);
  grip.rotation.z = 0.25;
  add(new THREE.BoxGeometry(0.1, 0.24, 0.12), DARK, 0.28, -0.24, 0);
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(1.42, 0.05, 0);
  g.add(muzzle);
  return g;
}

/** Where the hands are in each pose (figure units for a 6 ft player, facing +x). */
const HANDS: Record<PlayPose, [number, number, number]> = {
  stand: [1.0, 4.2, 0.45],
  crouch: [1.35, 3.75, 0.4],
  prone: [2.2, 0.62, 0.3],
};

/** Where the body bends at the waist in each pose (figure units, facing +x). */
const WAIST: Record<PlayPose, [number, number]> = {
  stand: [0, 3.05],
  crouch: [-0.05, 2.5],
  prone: [-0.5, 0.5],
};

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
  const group = makeFigure(h, pose === 'stand' ? 'standing' : pose);
  const hit = group.getObjectByName('hit') as THREE.Mesh | undefined;
  if (hit) {
    hit.removeFromParent();
    hit.geometry.dispose();
  }
  const s = h / 6;
  const gun = new THREE.Group();
  const [x, y, z] = HANDS[pose];
  gun.position.set(x * s, y * s, z * s);
  const marker = makeMarker();
  // Held a little back so the hands sit on the grip and the front of the body.
  marker.position.set(-0.15, 0, 0);
  // A bit oversized so it reads clearly from behind.
  marker.scale.setScalar(1.25);
  gun.add(marker);
  group.add(gun);
  // Split at the waist so a lean bends the upper body and the legs stay put.
  const upper = new THREE.Group();
  const [wx, wy] = WAIST[pose];
  const pivot = new THREE.Vector3(wx * s, wy * s, 0);
  upper.position.copy(pivot);
  for (const o of [...group.children]) {
    if ((o as THREE.Mesh).material === FIGURE_LEGS) continue;
    o.position.sub(pivot);
    upper.add(o);
  }
  group.add(upper);
  // No shadow from the player, so moving never redraws the shadow map.
  group.traverse((o) => ((o as THREE.Mesh).castShadow = false));
  group.rotation.order = 'YXZ';
  group.visible = false;
  return { group, gun, upper, waist: wy * s, muzzle: marker.getObjectByName('muzzle')! };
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
