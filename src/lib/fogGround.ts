import * as THREE from 'three';
import { FIELD_LENGTH, FIELD_WIDTH } from './types.ts';

// The low black fog and lit ground that Walk and Play share. Each works out for itself where the opps could see you:
// Walk in sightPaint.ts, and Play in game.js.

/** Soft random clumps for the fog, 0 to 1 per pixel. The same every time. Only a look: where the fog starts and stops never uses it. */
let clumps: HTMLCanvasElement | null = null;
export function fogClumps(W: number, H: number): HTMLCanvasElement {
  if (clumps) return clumps;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  // Small random pictures blown up and laid over each other: cheap, and smooth.
  const small = document.createElement('canvas');
  const s = small.getContext('2d')!;
  let seed = 7;
  for (const [n, a] of [[22, 1], [55, 0.5], [130, 0.33]]) {
    const w = (small.width = n);
    const h = (small.height = Math.round((n * H) / W));
    const d = s.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      seed = (seed * 16807) % 2147483647;
      d.data[i * 4 + 2] = (seed / 2147483647) * 255;
      d.data[i * 4 + 3] = 255;
    }
    s.putImageData(d, 0, 0);
    x.globalAlpha = a;
    x.imageSmoothingQuality = 'high';
    x.drawImage(small, 0, 0, W, H);
  }
  return (clumps = c);
}

/** How high the fog lies, in feet, and how many sheets it's made of. One draw, bottom sheet first. */
const FOG_TOP = 1;
const FOG_SHEETS = 4;

/** The fog and lit looks. `dim` also lights, a little, the ground where only your head shows.
 * `rim` is how far out the white line starts, from 0 to .5. Halfway up each edge in the picture is exact; the white line lies just outside it, on safe ground. */
export function zoneMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, lit: { value: 0 }, dim: { value: 0 }, rim: { value: 0.12 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: 'varying vec2 vUv; varying float up; void main() { vUv = uv; up = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float lit, dim, rim; varying vec2 vUv; varying float up;
void main() {
  vec3 m = texture2D(map, vUv).rgb;
  float soft = clamp(fwidth(m.g), .02, .3), head = smoothstep(.5 - soft, .5 + soft, m.g), body = smoothstep(.4, .6, m.r);
  float line = up > .01 ? 0. : smoothstep(rim - soft, rim + soft, m.g) * (1. - head);
  vec3 col; float a;
  if (lit > .5) { col = vec3(.62, .93, .42); a = mix((1. - body) * dim, .62, 1. - head); }
  else {
    col = mix(vec3(.05, .055, .065), vec3(.27, .28, .30), smoothstep(.3, .7, m.b));
    a = up > .01 ? smoothstep(up - .3, up + .3, m.b + .1) * m.r * m.r * .42 : mix(head * .45, .84, body);
  }
  gl_FragColor = vec4(mix(col, vec3(1.), line), max(a, line * .95));
}`,
  });
}

/** Flat sheets over the whole field from the ground up to FOG_TOP, as one shape. */
export function fogSheets(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let k = 0; k < FOG_SHEETS; k++) {
    const y = (FOG_TOP * k) / (FOG_SHEETS - 1);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      pos.push((u - 0.5) * FIELD_LENGTH, y, (0.5 - v) * FIELD_WIDTH);
      uv.push(u, v);
    }
    idx.push(4 * k, 4 * k + 1, 4 * k + 2, 4 * k, 4 * k + 2, 4 * k + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
