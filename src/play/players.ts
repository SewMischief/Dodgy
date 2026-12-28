// The paintball players in the game: one detailed person, drawn in a single go, wearing each team's colors.
// The shape (player.json) and its picture (player.webp) are made by scripts/players. The picture holds five gray panels, top to
// bottom: shading, second color, third color, and the two directions of the fine folds. Colors go on here, so every team color,
// mask, lens, skin, and hair comes out of the same two files.
import * as THREE from 'three';
import DATA from './player.json';
import SHEET from './player.webp?url';

/** The joints, in the order player.json numbers them. */
export const B = { pelvis: 0, chest: 1, head: 2, armR: 3, foreR: 4, handR: 5, armL: 6, foreL: 7, handL: 8, thighR: 9, shinR: 10, footR: 11, thighL: 12, shinL: 13, footL: 14, gun: 15 };

/** Where the joints are when the player stands at rest: x ahead, y up, z to the right, in feet. */
const REST = DATA.rest.map((m) => new THREE.Matrix4().fromArray(m));
export const rest = (b: number) => new THREE.Vector3().setFromMatrixPosition(REST[b].clone().invert());

interface Shapes { near: THREE.BufferGeometry[]; far: THREE.BufferGeometry[]; own: THREE.BufferGeometry; ownGun: THREE.BufferGeometry }
let shapes: Shapes | null = null;
function unpack(): Shapes {
  const raw = Uint8Array.from(atob(DATA.data), (c) => c.charCodeAt(0));
  const n = DATA.verts;
  let at = 0;
  const bytes = () => raw.subarray(at, (at += n));
  // Steps from one number to the next, low bytes first, then high bytes.
  const steps = (len: number) => {
    const out = new Uint16Array(len);
    for (let i = 0, v = 0; i < len; i++) {
      const d = raw[at + i] | (raw[at + len + i] << 8);
      out[i] = v = (v + ((d >> 1) ^ -(d & 1))) & 65535;
    }
    at += len * 2;
    return out;
  };
  const pos = new Float32Array(n * 3);
  for (let k = 0; k < 3; k++) {
    const q = steps(n);
    for (let i = 0; i < n; i++) pos[i * 3 + k] = DATA.lo[k] + (q[i] / 65535) * (DATA.hi[k] - DATA.lo[k]);
  }
  const uv = new Uint16Array(n * 2);
  for (let k = 0; k < 2; k++) steps(n).forEach((v, i) => (uv[i * 2 + k] = v));
  const [ox, oy] = [bytes(), bytes()];
  const nor = new Int8Array(n * 4);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.set((ox[i] - 127) / 127, (oy[i] - 127) / 127, 0);
    v.z = 1 - Math.abs(v.x) - Math.abs(v.y);
    if (v.z < 0) v.set((1 - Math.abs(v.y)) * (v.x < 0 ? -1 : 1), (1 - Math.abs(v.x)) * (v.y < 0 ? -1 : 1), v.z);
    v.normalize();
    nor.set([v.x * 127, v.y * 127, v.z * 127], i * 4);
  }
  const slot = bytes();
  const joint = new Uint8Array(n * 4);
  const share = new Uint8Array(n * 4);
  for (let k = 0; k < 3; k++) bytes().forEach((b, i) => (joint[i * 4 + k] = b));
  for (let k = 1; k < 3; k++) bytes().forEach((b, i) => (share[i * 4 + k] = b));
  for (let i = 0; i < n; i++) share[i * 4] = 255 - share[i * 4 + 1] - share[i * 4 + 2];
  const parts = {
    position: new THREE.BufferAttribute(pos, 3),
    normal: new THREE.BufferAttribute(nor, 4, true),
    uv: new THREE.BufferAttribute(uv, 2, true),
    slot: new THREE.BufferAttribute(slot.slice(), 1),
    skinIndex: new THREE.BufferAttribute(joint, 4),
    skinWeight: new THREE.BufferAttribute(share, 4, true),
  };
  const run: Record<string, Uint16Array> = {};
  for (const [name, len] of DATA.runs as Array<[string, number]>) run[name] = steps(len);
  const shape = (...names: string[]) => {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(parts)) g.setAttribute(k, a);
    const index = new Uint16Array(names.reduce((s, k) => s + run[k].length, 0));
    names.reduce((s, k) => (index.set(run[k], s), s + run[k].length), 0);
    return g.setIndex(new THREE.BufferAttribute(index, 1));
  };
  const hats = [0, 1, 2, 3];
  return { near: hats.map((h) => shape('body', 'hat' + h, 'gun')), far: hats.map((h) => shape('loBody', 'loHat' + h, 'loGun')), own: shape('gun', 'arms'), ownGun: shape('gun') };
}

// Two pictures shared by everyone. Until player.webp is in, they're plain, so a slow or missing file still leaves whole players.
const plain = (r: number, g: number, b: number, a: number) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.needsUpdate = true;
  return t;
};
const skin = { value: plain(150, 0, 0, 255) as THREE.Texture };
const folds = { value: plain(128, 128, 0, 255) as THREE.Texture };
export const loadPlayers = () =>
  new Promise<void>((done) => {
    const im = new Image();
    im.onerror = () => done();
    im.onload = () => {
      const s = im.naturalWidth;
      const c = document.createElement('canvas');
      c.width = c.height = s;
      const x = c.getContext('2d', { willReadFrequently: true })!;
      const out = [new Uint8Array(s * s * 4), new Uint8Array(s * s * 4)];
      [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1]].forEach(([to, ch], k) => {
        x.drawImage(im, 0, -k * s);
        const d = x.getImageData(0, 0, s, s).data;
        for (let i = 0; i < d.length; i += 4) out[to][i + ch] = d[i];
      });
      [skin, folds].forEach((u, k) => {
        const t = new THREE.DataTexture(out[k], s, s);
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.anisotropy = 4;
        t.needsUpdate = true;
        u.value.dispose();
        u.value = t;
      });
      done();
    };
    im.src = SHEET;
  });

export interface Kit { j: string; k: string; t: string; hit: string }
// What each player on a team brings: mask, lens, hair, skin, gloves, shoes, and marker. T is the team color, and K its dark one.
const LENS = ['#ff6a12', '#1f9fe0', '#2b2f36', '#d9a514', '#7a3bd1'];
const PEOPLE = [
  { hat: 0, skin: '#8a5a3c', hair: '#17110d', mask: '#1c1e21', lens: 0, glove: '#1d1f22', shoe: '#e9e9e6', gun: 'T' },
  { hat: 1, skin: '#d3a07c', hair: '#5a3a20', mask: '#e7e7e4', lens: 1, glove: '#2a2c30', shoe: '#26282b', gun: '#1f2226' },
  { hat: 2, skin: '#e0b08e', hair: '#a8793e', mask: 'T', lens: 2, glove: '#1d1f22', shoe: '#e9e9e6', gun: '#c9ccd0' },
  { hat: 3, skin: '#5b3826', hair: '#0f0c0a', mask: '#1c1e21', lens: 3, glove: 'K', shoe: '#dfe0dd', gun: 'T' },
  { hat: 0, skin: '#c08a63', hair: '#2a1c13', mask: '#8d949a', lens: 4, glove: '#2a2c30', shoe: '#2b2d31', gun: '#1f2226' },
];
const NUMBERS = [[7, 22, 3, 88, 14], [13, 50, 99, 6, 31]];

/** Three colors for each of the nine kinds of thing worn. The last number is how rough it is, and below zero is metal. */
function palette(kit: Kit, who: number, side: number) {
  const p = PEOPLE[(who + side * 2) % PEOPLE.length];
  const c = (v: string) => (v === 'T' ? kit.j : v === 'K' ? kit.k : v);
  const rows: Array<[string, number]> = [
    [kit.j, 0.82], [kit.k, 0.82], [kit.t, 0.8], // jersey
    [kit.k, 0.88], [kit.j, 0.84], [kit.t, 0.84], // pants
    [p.skin, 0.6], [p.hair, 0.6], [kit.k, 0.8], // skin
    [c(p.mask), 0.42], [LENS[(p.lens + side) % LENS.length], -0.12], ['#101214', 0.6], // mask
    [p.hat === 1 ? kit.k : kit.j, 0.85], [p.hair, 0.55], [p.hat === 1 ? kit.j : kit.t, 0.85], // headwear
    [c(p.glove), 0.75], [kit.j, 0.6], ['#101214', 0.7], // gloves
    [p.shoe, 0.6], [kit.j, 0.55], ['#17181a', 0.8], // shoes
    ['#1a1c1f', 0.8], ['#c3ced4', 0.22], [kit.j, 0.45], // pack
    [c(p.gun), -0.34], ['#15171a', 0.42], ['#aeb7bb', -0.3], // marker
  ];
  const q = new THREE.Color();
  return { hat: p.hat, pal: rows.map(([hex, r]) => (q.set(hex), new THREE.Vector4(q.r, q.g, q.b, r))) };
}

/** The name and number on a jersey: red is the ink, green its edge. */
function lettering(name: string, number: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 256, 256);
  x.textAlign = 'center';
  x.lineJoin = 'round';
  x.globalCompositeOperation = 'lighter';
  const put = (s: string, size: number, y: number, edge: number, wide: number) => {
    x.font = `800 ${size}px ${getComputedStyle(document.documentElement).getPropertyValue('--font') || 'sans-serif'}`;
    x.strokeStyle = '#0f0';
    x.lineWidth = edge;
    x.strokeText(s, 128, y, wide);
    x.fillStyle = '#f00';
    x.fillText(s, 128, y, wide);
  };
  if (name) put(name.toUpperCase(), 44, 50, 8, 230);
  put(String(number), 190, 226, 16, 236);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

function material(pal: THREE.Vector4[], kit: Kit, print: THREE.Texture | null) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  const u = {
    uSkin: skin, uFolds: folds, uPal: { value: pal }, uPrint: { value: print }, uInk: { value: new THREE.Color(kit.t) },
    uEdge: { value: new THREE.Color(kit.t === '#ffffff' ? kit.k : '#ffffff') }, uHit: { value: new THREE.Color(kit.hit) }, uOut: { value: 0 },
  };
  m.defines = { ...m.defines, USE_UV: '', ...(print && { PRINT: '' }) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute float slot;varying float vSlot;varying vec3 vRest;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlot=slot;vRest=position;');
    s.fragmentShader =
      `uniform sampler2D uSkin,uFolds,uPrint;uniform vec4 uPal[27];uniform vec3 uInk,uEdge,uHit;uniform float uOut;varying float vSlot;varying vec3 vRest;
` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec4 wear=texture2D(uSkin,vUv);int kind=int(vSlot+.5)*3;vec4 worn=mix(mix(uPal[kind],uPal[kind+1],wear.g),uPal[kind+2],wear.b);
#ifdef PRINT
if(kind==0&&abs(vRest.z)<.44){vec2 q=vRest.x<0.?vec2(.5+vRest.z/.92,(vRest.y-3.96)/.92):vec2(.5-(vRest.z+.24)/.34,(vRest.y-4.3)/.34);
 if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<(vRest.x<0.?1.:.75)){vec4 ink=texture2D(uPrint,q);worn.rgb=mix(mix(worn.rgb,uEdge,smoothstep(.35,.65,ink.g)),uInk,smoothstep(.35,.65,ink.r));}}
#endif
if(uOut>.5&&vRest.x>0.&&kind==0){vec2 q=vRest.zy-vec2(.1,4.25);float a=atan(q.y,q.x),r=length(q);if(r<.17+.05*sin(a*5.+1.)+.04*sin(a*9.)||length(q-vec2(.05,-.27))<.05||length(q-vec2(-.24,.14))<.045)worn=vec4(uHit,.12);}
diffuseColor.rgb=worn.rgb*min(wear.r*1.39,1.4);`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=abs(worn.w);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=worn.w<0.?.85:0.;')
        .replace(
          '#include <normal_fragment_maps>',
          `{vec2 f=texture2D(uFolds,vUv).rg*2.-1.;f=mix(f,vec2(0),step(length(f),.008));vec3 e=-vViewPosition,q0=dFdx(e),q1=dFdy(e);vec2 s0=dFdx(vUv),s1=dFdy(vUv);
vec3 n=normal*faceDirection,a=cross(q1,n),b=cross(n,q0),t=a*s0.x+b*s1.x,w=a*s0.y+b*s1.y;float k=max(dot(t,t),dot(w,w));k=k==0.?0.:inversesqrt(k);
normal=normalize(t*k*f.x+w*k*f.y+n*sqrt(max(0.,1.-dot(f,f))))*faceDirection;}`,
        );
  };
  return Object.assign(m, { out: u.uOut });
}

const M = new THREE.Matrix4();
const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
type V3 = [number, number, number];

/** One player. `own` is your own view: only the marker, gloves, and sleeves. */
export class Player {
  readonly mesh: THREE.SkinnedMesh;
  readonly key: string;
  private readonly mat: ReturnType<typeof material>;
  private readonly print: THREE.Texture | null;
  private readonly hat: number;
  constructor(kit: Kit, who: number, side: number, name = '', private readonly own = false) {
    shapes ??= unpack();
    this.key = [who, side, name].join();
    const { hat, pal } = palette(kit, who, side);
    this.hat = hat;
    this.print = own ? null : lettering(name, NUMBERS[side][who % 5]);
    this.mat = material(pal, kit, this.print);
    this.mesh = new THREE.SkinnedMesh(own ? shapes.own : shapes.near[hat], this.mat);
    const bones = REST.map(() => {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      this.mesh.add(b);
      return b;
    });
    this.mesh.bind(new THREE.Skeleton(bones, REST), new THREE.Matrix4());
    if (own) this.mesh.frustumCulled = false;
    else this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.5, 0), 6);
  }
  /** Fewer pieces when far away. */
  far(on: boolean) {
    this.mesh.geometry = (on ? shapes!.far : shapes!.near)[this.hat];
  }
  arms(on: boolean) {
    if (this.own) this.mesh.geometry = on ? shapes!.own : shapes!.ownGun;
  }
  out(on: boolean) {
    this.mat.out.value = on ? 1 : 0;
  }
  /** Puts a joint at a spot, pointing one way (`up`), and turned so its front faces `ahead`. */
  set(b: number, at: V3, up: V3, ahead: V3) {
    Y.set(...up).normalize();
    X.set(...ahead);
    X.addScaledVector(Y, -X.dot(Y)).normalize();
    Z.crossVectors(X, Y);
    this.place(b, M.makeBasis(X, Y, Z).setPosition(...at));
  }
  place(b: number, m: THREE.Matrix4) {
    this.mesh.skeleton.bones[b].matrix.copy(m);
  }
  /** Where a spot on the resting body has moved to with this joint. */
  carry(b: number, p: THREE.Vector3): V3 {
    return X.copy(p).applyMatrix4(REST[b]).applyMatrix4(this.mesh.skeleton.bones[b].matrix).toArray() as V3;
  }
  dispose() {
    this.mesh.skeleton.dispose();
    this.print?.dispose();
    this.mat.dispose();
  }
}
