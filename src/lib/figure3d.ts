import * as THREE from 'three';

export type Pose = 'standing' | 'crouch' | 'kneeling' | 'prone';

/** Order the player steps through when you hold on them. */
export const POSE_CYCLE: Pose[] = ['standing', 'crouch', 'kneeling', 'prone'];
export const POSE_NAME: Record<Pose, string> = { standing: 'Stand', crouch: 'Crouch', kneeling: 'Kneel', prone: 'Prone' };

/** Eye height for a person of height h in each pose, in feet. */
export function eyeFor(h: number, pose: Pose): number {
  if (pose === 'crouch') return h * 0.75;
  if (pose === 'kneeling') return h * 0.6;
  if (pose === 'prone') return Math.max(0.6, h * 0.15);
  return h * 0.93;
}

const SKIN = new THREE.MeshStandardMaterial({ color: 0xd9b38c, roughness: 0.8 });
const KIT = new THREE.MeshStandardMaterial({ color: 0x1b2b44, roughness: 0.7 });
/** The trousers material: legs are drawn with it, so Play can tell legs from the upper body. */
export const FIGURE_LEGS = KIT;
const JERSEY = new THREE.MeshStandardMaterial({ color: 0x1f8a70, roughness: 0.7 });
const HIT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const MASK = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 });

function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const len = a.distanceTo(b);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.01, len), 6, 12);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.castShadow = true;
  return m;
}

/**
 * A simple player figure for judging scale. Faces +x (down the field from the left end).
 * h is the person's height in feet.
 */
export function makeFigure(h: number, pose: Pose): THREE.Group {
  const g = new THREE.Group();
  const s = h / 6; // proportions drawn for a 6 ft person
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x * s, y * s, z * s);
  const add = (m: THREE.Mesh) => g.add(m);
  const headAt = (p: THREE.Vector3) => {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42 * s, 20, 16), SKIN);
    head.position.copy(p);
    head.castShadow = true;
    g.add(head);
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.44 * s, 20, 16, -Math.PI / 2.4, Math.PI / 1.2, Math.PI / 3, Math.PI / 2.6), MASK);
    mask.position.copy(p);
    g.add(mask);
  };
  if (pose === 'standing') {
    add(limb(v(0, 0.25, -0.35), v(0, 3.0, -0.3), 0.22 * s, KIT));
    add(limb(v(0, 0.25, 0.35), v(0, 3.0, 0.3), 0.22 * s, KIT));
    add(limb(v(0, 3.1, 0), v(0, 4.9, 0), 0.55 * s, JERSEY));
    add(limb(v(0, 4.7, -0.75), v(0.9, 3.6, -0.5), 0.17 * s, JERSEY));
    add(limb(v(0, 4.7, 0.75), v(1.1, 4.2, 0.1), 0.17 * s, JERSEY));
    headAt(v(0.05, 5.55, 0));
  } else if (pose === 'crouch') {
    // Athletic stance: feet wide and staggered, knees bent, chest forward, marker up.
    add(limb(v(-0.1, 2.45, -0.4), v(0.55, 1.35, -0.55), 0.23 * s, KIT));
    add(limb(v(0.55, 1.35, -0.55), v(0.35, 0.2, -0.65), 0.2 * s, KIT));
    add(limb(v(-0.1, 2.45, 0.4), v(0.2, 1.3, 0.6), 0.23 * s, KIT));
    add(limb(v(0.2, 1.3, 0.6), v(-0.45, 0.2, 0.7), 0.2 * s, KIT));
    add(limb(v(-0.05, 2.55, 0), v(0.55, 4.05, 0), 0.55 * s, JERSEY));
    add(limb(v(0.5, 3.9, -0.75), v(1.45, 3.55, -0.3), 0.17 * s, JERSEY));
    add(limb(v(0.5, 3.9, 0.75), v(1.35, 3.75, 0.15), 0.17 * s, JERSEY));
    headAt(v(0.8, 4.65, 0));
  } else if (pose === 'kneeling') {
    // Right knee on the ground, left foot forward.
    add(limb(v(0, 2.0, 0.35), v(0, 0.25, 0.4), 0.22 * s, KIT));
    add(limb(v(0, 0.25, 0.4), v(-1.6, 0.25, 0.4), 0.2 * s, KIT));
    add(limb(v(0, 2.0, -0.35), v(1.4, 1.75, -0.35), 0.22 * s, KIT));
    add(limb(v(1.4, 1.75, -0.35), v(1.4, 0.2, -0.35), 0.2 * s, KIT));
    add(limb(v(0, 2.1, 0), v(0.15, 3.6, 0), 0.55 * s, JERSEY));
    add(limb(v(0.15, 3.4, -0.75), v(1.1, 2.6, -0.4), 0.17 * s, JERSEY));
    add(limb(v(0.15, 3.4, 0.75), v(1.2, 3.0, 0.1), 0.17 * s, JERSEY));
    headAt(v(0.25, 4.25, 0));
  } else {
    // Lying flat, head toward +x.
    add(limb(v(-3.0, 0.3, -0.35), v(-0.6, 0.35, -0.3), 0.22 * s, KIT));
    add(limb(v(-3.0, 0.3, 0.35), v(-0.6, 0.35, 0.3), 0.22 * s, KIT));
    add(limb(v(-0.5, 0.5, 0), v(1.2, 0.55, 0), 0.5 * s, JERSEY));
    add(limb(v(1.0, 0.45, -0.75), v(2.3, 0.35, -0.3), 0.17 * s, JERSEY));
    add(limb(v(1.0, 0.45, 0.75), v(2.3, 0.4, 0.2), 0.17 * s, JERSEY));
    headAt(v(1.9, 0.8, 0));
  }
  // Invisible, finger-sized grab area so the player is easy to pick up.
  const hitH = pose === 'prone' ? 1.6 * s : pose === 'standing' ? 6 * s : 4.8 * s;
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(pose === 'prone' ? 2.6 * s : 1.6 * s, pose === 'prone' ? 2.6 * s : 1.6 * s, hitH, 12), HIT);
  hit.position.y = hitH / 2;
  hit.name = 'hit';
  g.add(hit);
  return g;
}

export function disposeFigure(g: THREE.Group) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
  });
}
