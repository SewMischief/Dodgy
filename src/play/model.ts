// Made by AC. Gets the players' shapes and pictures. The game opens with an empty field, and then it calls load() and loadOwn(),
// so the menu doesn't wait for the players.
import * as THREE from 'three';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { JERSEY } from './kit';
import FILE from './player.glb?url';
import OWN from './own.glb?url';

export type Look = THREE.MeshStandardMaterial;
/** Everyone, and your own marker and arms. */
export let all: GLTF, mine: GLTF | undefined;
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
export const outfit = (j: 'A' | 'B') => Promise.all([look(all, looks, j), mine && look(mine, ownLooks, j)]);
/** The jersey to draw: the one asked for, or your team's while that one's pictures aren't ready. */
export const worn = (j = JERSEY) => (looks[j] ? j : looks[JERSEY] ? JERSEY : 'A');
// Both files start coming in right away, while the app gets the field ready.
const files = [FILE, OWN].map((f) => fetch(f).then((r) => r.arrayBuffer()));
for (const f of files) f.catch(() => {}); // whoever waits for it hears about it
async function shapes(file: Promise<ArrayBuffer>) {
  const g = await new GLTFLoader().parseAsync(await file, '');
  g.scene.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) src[m.name] = m; });
  return g;
}
export async function load() {
  all = await shapes(files[0]);
  await Promise.all([outfit(JERSEY), look(all, looks, 'any')]);
  if (!looks[JERSEY]) await outfit('A');
}
/** Your own marker and arms. */
export async function loadOwn() {
  const g = await shapes(files[1]);
  await look(g, ownLooks, worn());
  mine = g;
}
