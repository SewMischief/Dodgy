// Made by AC. Gets the players' shapes and pictures. main.ts waits for load() and only then opens the game, so nothing in the
// game has to wait while it's being read: Safari can hang or fail on a file that does (bugs.webkit.org/show_bug.cgi?id=242740).
import * as THREE from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { JERSEY } from './kit';
import FILE from './player.glb?url';
import OWN from './own.glb?url';

export type Look = THREE.MeshStandardMaterial;
/** Everyone, and your own marker and arms. */
export let all: GLTF, mine: GLTF;
/** The shapes, by name: near, far, tiny, and own. */
export const src: Record<string, THREE.SkinnedMesh> = {};
const NAMES = { A: 'UJ-A', B: 'UJ-B', any: 'any color' };
/** The pictures that are ready: a jersey's, and the ones that take any color. */
export const looks: Partial<Record<keyof typeof NAMES, Look>> = {}, ownLooks: typeof looks = {};
async function look(from: GLTF, into: typeof looks, k: keyof typeof NAMES) {
  const i = (from.parser.json.materials as { name: string }[]).findIndex((m) => m.name === NAMES[k]);
  if (i < 0) return; // UJ-B's pictures are left out of the files for now, to keep the download small
  const m = (await from.parser.getDependency('material', i)) as Look;
  m.roughnessMap = m.metalnessMap = null; // players.ts reads both from the shade picture
  for (const t of [m.normalMap!, m.aoMap!]) t.minFilter = THREE.LinearMipmapNearestFilter; // folds and shade: quicker to look up, and it looks the same
  m.normalScale.copy((src.near.material as Look).normalScale); // the loader flips this one way for pictures without tangents; every look has to match
  into[k] = m;
}
/** Gets a jersey's pictures ready. Only the one your team wears is, so the other takes up no memory. */
export const outfit = (j: 'A' | 'B') => Promise.all([look(all, looks, j), look(mine, ownLooks, j)]);
/** The jersey to draw: the one asked for, or your team's while that one's pictures aren't ready. */
export const worn = (j = JERSEY) => (looks[j] ? j : looks[JERSEY] ? JERSEY : 'A');
export async function load() {
  [all, mine] = await Promise.all([FILE, OWN].map((f) => new GLTFLoader().loadAsync(f)));
  for (const g of [all, mine]) g.scene.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) src[m.name] = m; });
  await Promise.all([outfit(JERSEY), look(all, looks, 'any')]);
  if (!looks[JERSEY]) await outfit('A');
}
