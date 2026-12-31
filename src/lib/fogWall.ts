import * as THREE from 'three';

// A see-through wall that stands on the edge of Play's black fog, so you notice where danger starts (Goldy, Dec 30).
// It's drawn from the fog's own picture, so it stands right where the fog does.

/** Points along one edge, in squares of the picture, with the danger always on the same side. */
type Line = [number, number][];

/** The lines where a W x H grid crosses halfway. `at` is above 0 in danger. */
export function edgeLines(W: number, H: number, at: (i: number, j: number) => number): Line[] {
  // Each crossing has a number of its own: 2 per square, for its lower side and its left side.
  const next = new Map<number, number>();
  const spot = new Map<number, [number, number]>();
  const cuts = [[], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2], [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], []];
  for (let j = 0; j < H - 1; j++) {
    let a = at(0, j), d = at(0, j + 1);
    for (let i = 0; i < W - 1; i++) {
      const b = at(i + 1, j), c = at(i + 1, j + 1);
      const cut = cuts[(a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0)];
      for (let k = 0; k < cut.length; k += 2) {
        const ends = [cut[k], cut[k + 1]].map((side) => {
          const id = 2 * (side === 2 ? (j + 1) * W + i : side === 1 ? j * W + i + 1 : j * W + i) + (side % 2);
          if (!spot.has(id)) spot.set(id, side === 0 ? [i + a / (a - b), j] : side === 1 ? [i + 1, j + b / (b - c)] : side === 2 ? [i + d / (d - c), j + 1] : [i, j + a / (a - d)]);
          return id;
        });
        next.set(ends[0], ends[1]);
      }
      a = b;
      d = c;
    }
  }
  const lines: Line[] = [];
  const run = (from: number) => {
    const line: Line = [];
    let k: number | undefined = from;
    while (k !== undefined) {
      line.push(spot.get(k)!);
      const to = next.get(k);
      next.delete(k);
      k = to;
    }
    if (line.length > 40) lines.push(line); // no wall around a spot too small to stand in
  };
  // Lines that start somewhere first, then the closed loops.
  const inner = new Set(next.values());
  for (const k of [...next.keys()]) if (!inner.has(k)) run(k);
  for (const k of [...next.keys()]) if (next.has(k)) run(k);
  return lines;
}

/** Takes the stair steps out of a line. Its ends stay put. */
function smooth(line: Line): Line {
  for (let r = 0; r < 4; r++) line = line.map((p, i) => (i && i < line.length - 1 ? [(line[i - 1][0] + p[0] * 2 + line[i + 1][0]) / 4, (line[i - 1][1] + p[1] * 2 + line[i + 1][1]) / 4] : p));
  return line;
}

/** The looks, in the order of Play's setting: 1 fog (low, along the floor), 2 light, and 3 stripes. Feet high, and how many layers deep. */
const LOOKS = [{ high: 1.8, deep: 3 }, { high: 5, deep: 1 }, { high: 3.4, deep: 1 }];
/** Where one layer stands, in feet from the one before. */
const GAP = 0.7;

const vertexShader = `attribute vec4 spot; attribute vec2 side; uniform float high; varying float s, v, layer, d, y, face;
void main() {
  s = spot.z; v = spot.w; layer = float(gl_InstanceID); y = v * high;
  vec2 p = spot.xy + side * layer * ${GAP};
  d = distance(p, cameraPosition.xz); face = abs(dot(side, cameraPosition.xz - p)) / max(d, .1);
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, y + .04, p.y, 1.);
}`;
const fragmentShader = `uniform float look, time; varying float s, v, layer, d, y, face;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // It fades out far away, and right in front of your face as you walk through.
  float near = (1. - smoothstep(10., 24., d)) * smoothstep(1.8, 4.5, d), a; vec3 col;
  if (near <= 0.) discard;
  if (look < 1.5) {
    float q = noise(vec2(s * .8 + layer * 7.3 + time * .25, y * 1.2 - time * .2)) * .6 + noise(vec2(s * 2. - layer * 3.1, y * 2.4 - time * .35)) * .4;
    a = (1. - smoothstep(.3, .85, v + (.5 - q) * 1.2)) * min(.85, .04 + 1.7 * q * q * q + .3 * q);
    a *= (1. - smoothstep(.5, 1., v)) * smoothstep(0., .5, face); // no hard top, and no hard edge where it turns a corner
    col = mix(vec3(.05, .055, .065), vec3(.62, .63, .66), smoothstep(.3, .75, q));
  } else if (look < 2.5) {
    float beams = .35 + 1.44 * noise(vec2(s * 2.6, time * .4)) * noise(vec2(s * .7 + 9., time * .2));
    a = pow(1. - v, 1.3) * .6 * beams + smoothstep(.05, 0., v) * .4;
    col = vec3(1.);
  } else {
    float at = (s + y) / 1.7, soft = fwidth(at), f = fract(at + time * .25), dark = smoothstep(0., soft, f) * (1. - smoothstep(.5, .5 + soft, f));
    a = mix(.16, .62, dark) * (1. - smoothstep(.55, 1., v) * .85);
    col = mix(vec3(1.), vec3(.03), dark);
  }
  gl_FragColor = vec4(col, a * near);
}`;

export class FogWall {
  readonly group = new THREE.Group();
  private uniforms = { look: { value: 0 }, high: { value: 0 }, time: { value: 0 } };
  private wall: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** Marks how near the wall is, before it's drawn, so only its nearest side shows and stripes never cross. */
  private first: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** How far along its line each square foot was, so the pattern stays put when the line is worked out again. */
  private along = new Map<number, number>();

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    const both = { uniforms: this.uniforms, vertexShader, side: THREE.DoubleSide, transparent: true, toneMapped: false };
    this.wall = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...both, fragmentShader, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    this.first = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...both, colorWrite: false, fragmentShader: 'varying float d; void main() { if (d < 3. || d > 23.) discard; gl_FragColor = vec4(0.); }' }));
    this.first.renderOrder = 4;
    this.wall.renderOrder = 5;
    for (const m of [this.first, this.wall]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
  }

  /** Stands the wall where a W x H picture crosses halfway. `size` is a square's width in feet, and `me` is where you are. */
  build(W: number, H: number, at: (i: number, j: number) => number, size: number, me: { x: number; y: number }) {
    const lines = edgeLines(W, H, at).map((l) => smooth(l.map(([x, y]) => [(x + 0.5) * size, (y + 0.5) * size])));
    let n = 0;
    for (const l of lines) n += l.length;
    const spot = new Float32Array(n * 8), side = new Float32Array(n * 4), idx = new Uint32Array(Math.max(0, n - lines.length) * 6);
    const was = this.along, now = new Map<number, number>();
    const key = (p: [number, number]) => Math.floor(p[1]) * 1000 + Math.floor(p[0]);
    let v = 0, k = 0;
    for (const l of lines) {
      const far = new Float32Array(l.length);
      let shift = 0, best = Infinity;
      for (let i = 0; i < l.length; i++) {
        if (i) far[i] = far[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
        const old = was.get(key(l[i])), d = Math.hypot(l[i][0] - me.x, l[i][1] - me.y);
        if (old !== undefined && d < best) {
          best = d;
          shift = old - far[i];
        }
      }
      for (let i = 0; i < l.length; i++) {
        const [x, y] = l[i], a = l[Math.max(0, i - 2)], b = l[Math.min(l.length - 1, i + 2)], h = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = far[i] + shift;
        now.set(key(l[i]), s);
        for (const up of [0, 1]) {
          spot.set([x, y, s, up], v * 4);
          side.set([-(b[1] - a[1]) / h, (b[0] - a[0]) / h], v * 2);
          v++;
        }
        if (i) {
          idx.set([v - 4, v - 2, v - 3, v - 3, v - 2, v - 1], k);
          k += 6;
        }
      }
    }
    this.along = now;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('spot', new THREE.BufferAttribute(spot, 4));
    g.setAttribute('side', new THREE.BufferAttribute(side, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.wall.geometry.dispose();
    this.wall.geometry = this.first.geometry = g;
  }

  /** Picks a look, 1 to 3, and moves it along. */
  show(look: number, time: number) {
    const { high, deep } = LOOKS[look - 1];
    this.uniforms.look.value = look;
    this.uniforms.high.value = high;
    this.uniforms.time.value = time;
    this.wall.geometry.instanceCount = deep;
    this.first.visible = deep === 1;
  }

  dispose() {
    this.wall.geometry.dispose();
    this.wall.material.dispose();
    this.first.material.dispose();
  }
}
