import * as THREE from 'three';

/**
 * The worn kit's look, in Walk and in Play (Goldy's pick BW-A and BW-D, Dec 29): the vinyl is faded and dusty, dirty near the turf, scuffed, and lightly
 * creased. One small picture holds dust, scuffs, and the light on the creases side by side, and they become the red, green, and blue of one that repeats
 * every 8 ft. Looks only.
 */
let map: THREE.Texture | null = null;
const waiting = new Set<() => void>();

/** The picture, loaded the first time something is worn. `onReady` hears when it's in, unless it already was. */
export function wearMap(onReady: () => void): THREE.Texture {
  if (map?.image) return map;
  waiting.add(onReady);
  if (map) return map;
  const t = (map = new THREE.Texture());
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapNearestFilter;
  const im = new Image();
  im.onload = () => {
    const n = im.height;
    const paint = (f: (x: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas');
      c.width = c.height = n;
      f(c.getContext('2d')!);
      return c;
    };
    t.image = paint((x) => {
      x.globalCompositeOperation = 'lighter';
      ['#f00', '#0f0', '#00f'].forEach((color, i) =>
        x.drawImage(
          paint((y) => {
            y.drawImage(im, -i * n, 0);
            y.globalCompositeOperation = 'multiply';
            y.fillStyle = color;
            y.fillRect(0, 0, n, n);
          }),
          0,
          0,
        ),
      );
    });
    t.needsUpdate = true;
    for (const f of waiting) f();
    waiting.clear();
  };
  // Without it (offline, before it was ever saved) the vinyl is only faded and dirty. The next one to ask tries again.
  im.onerror = () => {
    map = null;
    waiting.clear();
  };
  im.src = './bunker-wear.webp';
  return t;
}

/** What a dot does with the picture. `at` is where to look, and `dirt` is how dusty, dirty, and scuffed it can get there. */
export const WEAR_GLSL = (at: string, dirt: string) => `{vec3 a=texture2D(tWear,${at}).rgb;vec2 d=clamp(vec2(a.r*2.5,a.r*-1.31)+${dirt}.xy,0.,1.);
diffuseColor.rgb=mix(mix(mix(diffuseColor.rgb*(.9+a.b*.2),vec3(.24,.19,.11),d.x*.35),vec3(.075,.07,.035),d.y*.7),vec3(.5,.42,.38),a.g*${dirt}.z);}`;

/** Sun and dust come in patches a few feet wide. */
const patch = (x: number, y: number, z: number) => 0.5 + 0.12 * (Math.sin(x * 0.31 + z * 0.17 + y * 0.4) + Math.sin(z * 0.37 - x * 0.13 + y * 0.25 + 2));
const in01 = (v: number) => Math.min(1, Math.max(0, v));
/** How worn a spot on the field is, `y` feet up and facing `up` (0 to 1): how faded, then how dusty, dirty, and scuffed. */
export function wearAt(x: number, y: number, z: number, up: number): [number, number, number, number] {
  const e = patch(x, y, z);
  const h = in01((4.5 - y) / 4);
  return [0.6 * in01(0.35 + up * 0.9 + (e - 0.5) * 1.6), (e * 0.4 + up * 0.12 - 0.42) * 4.17, 0.5 + 0.68 * (1.2 - y - (e * 0.4 - 0.5) * 3.2), 0.375 * (0.35 + 0.65 * h * h * (3 - 2 * h))];
}
/** A color with the sun on it for years. */
export function faded(r: number, g: number, b: number, k: number): [number, number, number] {
  const gray = r * 0.3 + g * 0.6 + b * 0.1 + 0.05;
  const f = (c: number) => c + ((c * 0.7 + gray * 0.3) * 1.08 + 0.012 - c) * k;
  return [f(r), f(g), f(b)];
}
/** Each bunker takes its own part of the picture. */
export const wearFrom = (x: number, z: number) => x * 0.37 + z * 0.61;

/** A bunker with the picture laid over it: which corner each new one was, where it looks in the picture, and the triangles. */
export interface Wrapped {
  at: number[];
  uv: number[];
  idx: number[];
}
/**
 * Lays the picture over a bunker from whichever side each triangle faces, and carries it on around the corners. Corners where it turns are doubled.
 * Numbers come in threes: along the bunker, across it, and up.
 */
export function wrapWear(pos: ArrayLike<number>, nor: ArrayLike<number>, idx: ArrayLike<number>): Wrapped {
  // Where the sides turn into each other, or how far out they go if they never do.
  let [cx, cy, n, mx, my] = [0, 0, 0, 0, 0];
  for (let i = 0; i < pos.length; i += 3) {
    const [u, v, a, b] = [pos[i], pos[i + 1], nor[i], nor[i + 1]].map(Math.abs);
    mx = Math.max(mx, u);
    my = Math.max(my, v);
    if (Math.abs(nor[i + 2]) < 0.5 && a < b * 1.3 && b < a * 1.3) {
      cx += u;
      cy += v;
      n++;
    }
  }
  cx = n ? cx / n : mx;
  cy = n ? cy / n : my;
  const out: Wrapped = { at: [], uv: [], idx: [] };
  const seen = new Map<number, number>();
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => nor[idx[t] * 3 + k] + nor[idx[t + 1] * 3 + k] + nor[idx[t + 2] * 3 + k]);
    // The four sides, going around, and the top.
    const side = Math.abs(c) > Math.max(Math.abs(a), Math.abs(b)) ? 4 : Math.abs(a) > Math.abs(b) ? (a > 0 ? 0 : 2) : b > 0 ? 1 : 3;
    for (let k = 0; k < 3; k++) {
      const i = idx[t + k];
      let o = seen.get(i * 5 + side);
      if (o === undefined) {
        seen.set(i * 5 + side, (o = out.at.length));
        out.at.push(i);
        const [u, v, h] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
        out.uv.push([v, cy + cx - u, (cy + cx) * 2 - v, (cy + cx) * 3 + u, u][side] / 8, (side === 4 ? v : h) / 8);
      }
      out.idx.push(o);
    }
  }
  return out;
}

// ---- Walk -----------------------------------------------------------------------------------------

const wrapped = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** The same shape with the picture laid over it, worked out once. */
function wornShape(g: THREE.BufferGeometry): THREE.BufferGeometry {
  let w = wrapped.get(g);
  if (w) return w;
  const [P, N] = [g.getAttribute('position'), g.getAttribute('normal')];
  const swap = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getZ(i), a.getY(i)]).flat();
  const over = wrapWear(swap(P), swap(N), g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i));
  w = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const s = a.itemSize;
    const to = new Float32Array(over.at.length * s);
    over.at.forEach((i, j) => {
      for (let k = 0; k < s; k++) to[j * s + k] = a.getComponent(i, k);
    });
    w.setAttribute(name, new THREE.BufferAttribute(to, s));
  }
  w.setAttribute('aWear', new THREE.Float32BufferAttribute(over.uv, 2));
  w.setIndex(over.idx);
  w.boundingBox = g.boundingBox;
  w.boundingSphere = g.boundingSphere;
  // The plain shape goes when the field closes, and this one with it.
  const both = w;
  g.addEventListener('dispose', () => both.dispose());
  wrapped.set(g, w);
  return w;
}

const plain = new WeakMap<THREE.Mesh, THREE.BufferGeometry>();
/** Puts the worn look on one of Walk's bunkers, or takes it off. */
export function wearBunker(m: THREE.Mesh, on: boolean, onReady: () => void) {
  const was = plain.get(m);
  if (on === !!was) return;
  const mat = m.material as THREE.MeshPhysicalMaterial;
  const k = on ? 1 : -1;
  if (on) {
    plain.set(m, m.geometry);
    m.geometry = wornShape(m.geometry);
    mat.userData.wear = { value: wearMap(onReady) };
    mat.defines = { ...mat.defines, WORN: '' };
  } else {
    m.geometry = was!;
    plain.delete(m);
    delete mat.defines!.WORN;
  }
  mat.roughness += 0.2 * k;
  mat.clearcoat *= on ? 0.4 : 2.5;
  mat.needsUpdate = true;
}
/** For the bunkers' shader (patchBunkerMaterial): the same sums as wearAt and faded, since there a bunker moves without its corners changing. */
export const WORN_VERTEX_HEAD = `#ifdef WORN
attribute vec2 aWear;
varying vec2 vWearAt;
varying vec4 vWear;
#endif`;
export const WORN_VERTEX = `#ifdef WORN
{ vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
  float up = max(0.0, normalize(mat3(modelMatrix) * normal).y);
  float e = 0.5 + 0.12 * (sin(p.x * 0.31 + p.z * 0.17 + p.y * 0.4) + sin(p.z * 0.37 - p.x * 0.13 + p.y * 0.25 + 2.0));
  float h = clamp((4.5 - p.y) / 4.0, 0.0, 1.0);
  vWearAt = aWear + vec2(dot(modelMatrix[3].xz, vec2(0.37, 0.61)), 0.0);
  vWear = vec4((e * 0.4 + up * 0.12 - 0.42) * 4.17, 0.5 + 0.68 * (1.2 - p.y - (e * 0.4 - 0.5) * 3.2), 0.375 * (0.35 + 0.65 * h * h * (3.0 - 2.0 * h)), 0.6 * clamp(0.35 + up * 0.9 + (e - 0.5) * 1.6, 0.0, 1.0)); }
#endif`;
export const WORN_FRAGMENT_HEAD = `#ifdef WORN
uniform sampler2D tWear;
varying vec2 vWearAt;
varying vec4 vWear;
#endif`;
export const WORN_FRAGMENT = `#ifdef WORN
diffuseColor.rgb = mix(diffuseColor.rgb, (diffuseColor.rgb * 0.7 + 0.3 * (dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) + 0.05)) * 1.08 + 0.012, vWear.w);
${WEAR_GLSL('vWearAt', 'vWear')}
#endif`;
/** A logo on worn vinyl is a little dusty and dull too. */
export const WORN_LOGO = { color: '#e2d9cb', dull: 0.25 };
