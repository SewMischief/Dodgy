import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BunkerType } from './types';

// Real bunker shapes from Goldy's 3D-printer files (made by scripts/stl-import.mjs).
// Loaded with the 3D view only, so the 2D editor stays light.
const files = import.meta.glob<{ q?: number; position: number[]; index: number[] }>(['./shapes/*.json', '!./shapes/outlines.json'], { eager: true, import: 'default' });
const shapes = new Map(Object.entries(files).map(([path, data]) => [path.replace(/^.*\/(.*)\.json$/, '$1'), data]));

/** The bunker's real shape stretched to its length, height and width, or null if it has none. */
export function modelGeometry(t: BunkerType): THREE.BufferGeometry | null {
  const data = t.model ? shapes.get(t.model) : undefined;
  if (!data) return null;
  const pos = new Float32Array(data.position.length);
  // Shape files keep their corners as whole thousandths (q: 1000) to stay small.
  const q = data.q ?? 1;
  const s = [t.length / q, t.height / q, t.width / q];
  for (let i = 0; i < pos.length; i++) pos[i] = data.position[i] * s[i % 3];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(data.index);
  // Smooth over the soft vinyl, but keep the crisp seams (Dorito edges, bottoms) sharp.
  const out = toCreasedNormals(g, (60 * Math.PI) / 180);
  g.dispose();
  return out;
}
