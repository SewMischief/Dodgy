// Made by AC. Gets the players' shapes and pictures. main.ts waits for load() and only then opens the game, so nothing in the
// game has to wait while it's being read: Safari can hang or fail on a file that does (bugs.webkit.org/show_bug.cgi?id=242740).
import type * as THREE from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { JERSEY } from './kit';
import FILE from './player.glb?url';
import OWN from './own.glb?url';

export type Look = THREE.MeshStandardMaterial;
/** Everyone, and your own marker and arms. */
export let all: GLTF, mine: GLTF;
/** The shapes, by name: near, far, and own. */
export const src: Record<string, THREE.SkinnedMesh> = {};
/** The pictures, by jersey: UJ-A, UJ-B, and any color. */
export const looks: Look[] = [], ownLooks: Look[] = [];
export const ANY = 2, worn = (j: 'A' | 'B') => (j === 'B' ? 1 : 0);
async function look(from: GLTF, into: Look[], i: number) {
  const m = (await from.parser.getDependency('material', i)) as Look;
  m.map!.anisotropy = 4;
  m.normalScale.copy((src.near.material as Look).normalScale); // the loader flips this one way for pictures without tangents; every look has to match
  into[i] = m;
}
/** Gets a jersey's pictures ready. Only the one your team wears is, so the other takes up no memory. */
export const outfit = (j: 'A' | 'B') => Promise.all([look(all, looks, worn(j)), look(mine, ownLooks, worn(j))]);
export async function load() {
  [all, mine] = await Promise.all([FILE, OWN].map((f) => new GLTFLoader().loadAsync(f)));
  for (const g of [all, mine]) g.scene.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) src[m.name] = m; });
  await Promise.all([outfit(JERSEY), look(all, looks, ANY)]);
}
