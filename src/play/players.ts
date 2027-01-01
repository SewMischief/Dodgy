// Made by AC. The players you see in Play: one body on sixteen joints, dressed by a picture. Names and numbers are drawn here.
// model.ts has to have loaded first, so the game only reads this file after that.
import * as THREE from 'three';
import { ALIEN, BLOCK, OCTAGON } from './letters';
import { all, type Look, looks, ownLooks, src, worn } from './model';

/** The joints, in the order player.glb numbers them. */
export const B = { pelvis: 0, chest: 1, head: 2, armR: 3, foreR: 4, handR: 5, armL: 6, foreL: 7, handL: 8, thighR: 9, shinR: 10, footR: 11, thighL: 12, shinL: 13, footL: 14, gun: 15 };
type V3 = [number, number, number];
const REST = src.near.skeleton.boneInverses;

// ---- names and numbers: one small picture per player, laid over the jersey's back, both sides of the hopper, and UJ-B's shoulders
const SIZE = [512, 324], BACK = [0, 0, 360, 322], HOP = [364, 0, 148, 113], ARM = [364, 118, 148, 81];
type Pen = CanvasRenderingContext2D;
/** UJ-A's letters, centered on x, standing on y, no wider than `most`. `arch` drops both ends. */
function block(c: Pen, text: string, x: number, y: number, em: number, most: number, wide = 1, arch = 0) {
  const set = [...text].filter((ch) => BLOCK[ch]), w = set.reduce((n, ch) => n + BLOCK[ch][0], 0), k = em / 1000, sx = Math.min(k * wide, most / w);
  let at = -w / 2;
  for (const ch of set) {
    const [step, path] = BLOCK[ch];
    c.save(); c.translate(x + at * sx, y + arch * ((at + step / 2) / (w / 2)) ** 2); c.scale(sx, k); c.fill(new Path2D(path)); c.restore();
    at += step;
  }
}
const stroke = (c: Pen, s: number[], X: (v: number) => number, Y: (v: number) => number) => { c.beginPath(); for (let i = 0; i < s.length; i += 2) c[i ? 'lineTo' : 'moveTo'](X(s[i]), Y(s[i + 1])); c.stroke(); };
/** UJ-B's letters, hanging from y, h tall. */
function alien(c: Pen, text: string, x: number, y: number, h: number, most: number, arch: number) {
  const set = [...text].filter((ch) => ALIEN[ch]), w = set.reduce((n, ch) => n + ALIEN[ch][0], 0), sx = Math.min(h, most / w), wide = h * .124;
  let at = -w / 2;
  for (const ch of set) {
    const [step, strokes, rings] = ALIEN[ch], a = at, top = y + arch * ((at + step / 2) / (w / 2)) ** 2, X = (v: number) => x + (a + v) * sx, Y = (v: number) => top + v * h;
    c.lineWidth = wide;
    for (const s of strokes) stroke(c, s, X, Y);
    for (let i = 0; i < rings.length; i += 3) {
      const r = rings[i + 2] * h, disc = (q: number) => { c.beginPath(); c.arc(X(rings[i]), Y(rings[i + 1]), q, 0, 7); };
      disc(r); c.fill();
      if (r > wide * .62) { c.globalCompositeOperation = 'destination-out'; disc(r - wide * .62); c.fill(); c.globalCompositeOperation = 'source-over'; }
    }
    at += step;
  }
}
/** UJ-B's numbers, hanging from y, h tall. */
function octagon(c: Pen, text: string, x: number, y: number, h: number, most: number) {
  const set = [...text].filter((ch) => OCTAGON[ch]), step = (ch: string) => (ch === '1' ? 223 : 360) + 188, w = set.reduce((n, ch) => n + step(ch), -90), k = h / 798, sx = Math.min(k, most / w);
  let at = 49 - w / 2;
  c.lineWidth = 98 * k;
  for (const ch of set) { const a = at; for (const s of OCTAGON[ch]) stroke(c, s, (v) => x + (a + v) * sx, (v) => y + (v + 49) * k); at += step(ch); }
}
const drawn = new Map<string, THREE.CanvasTexture>();
/** The picture for one player. Left out, there is no number, and the back says UPRISING. */
function label(jersey: 'A' | 'B', name: string, number: string) {
  const key = [jersey, name, number].join('|');
  let t = drawn.get(key);
  if (!t) {
    const cv = document.createElement('canvas'), c = cv.getContext('2d')!;
    [cv.width, cv.height] = SIZE;
    c.lineCap = c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = 'rgb(222,224,232)';
    const mid = (z: number[]) => z[0] + z[2] / 2;
    if (jersey === 'A') {
      c.shadowColor = 'rgba(120,125,170,.8)'; c.shadowBlur = 7;
      block(c, name, mid(BACK), 89, 103, 346, 1, 8); block(c, number, mid(BACK), 313, 231, 320, 1.12);
      c.shadowBlur = 0; block(c, number, mid(HOP), HOP[1] + 107, 130, 140);
    } else {
      octagon(c, number, mid(BACK), 98, 218, 330); octagon(c, number, mid(HOP), HOP[1] + 3, 86, 138); octagon(c, number, mid(ARM), ARM[1] + 2, 77, 140);
      c.fillStyle = c.strokeStyle = 'rgb(52,84,196)'; alien(c, name, mid(BACK), 11, 64, 340, -6);
    }
    t = new THREE.CanvasTexture(cv); t.flipY = false; t.premultiplyAlpha = true; t.anisotropy = 8; drawn.set(key, t);
  }
  return t;
}

// ---- how the picture is lit
const glsl = (v: number[]) => `vec4(${v.map((n, i) => (n / SIZE[i % 2]).toFixed(6)).join()})`;
const HEAD = 'uniform sampler2D label;uniform vec3 kit,skin,wrap;uniform vec4 hit;varying vec2 vTag;varying vec3 vRest;\n';
const DYE = 'diffuseColor.rgb*=mix(vec3(1.),kit,sampledDiffuseColor.a);diffuseColor.a=opacity;';
// one look at the shade, roughness, and metal picture does for all three. A player who's out wears the paint that got them, on the chest
const INK = `vec4 orm=texture2D(aoMap,vAoMapUv);{float q=vTag.x*16.,z=floor(q*.5);vec2 l=vec2(q-z*2.-.5,vTag.y*3.-1.),dx=dFdx(l),dy=dFdy(l),c=step(0.,l)*step(l,vec2(1.));if(z>3.5)diffuseColor.rgb*=z==4.?skin:z==5.?wrap:vec3(1.);
else if(z>.5&&c.x*c.y>0.){vec4 r=z<1.5?${glsl(BACK)}:z<2.5?${glsl(HOP)}:${glsl(ARM)},i=textureGrad(label,r.xy+l*r.zw,dx*r.zw,dy*r.zw);diffuseColor.rgb=mix(diffuseColor.rgb,pow(i.rgb/max(i.a,.004),vec3(2.2))*(.42+.58*orm.r),i.a);}}
if(hit.a!=0.){vec3 d=vRest*vec3(1.,1.,hit.a)-vec3(1.05,4.18,-.12);if(abs(d.x)<.45){float a=atan(d.y,d.z),r=length(d.yz)*(1.+.13*sin(a*3.+.6)+.09*sin(a*7.+2.)+.07*sin(a*12.)),q=min(r-.19,length((d.yz-vec2(clamp(d.y,-.46,0.),.05))*vec2(.6,1.))-.024);
q=min(min(q,length((d.yz-vec2(clamp(d.y,-.33,0.),-.09))*vec2(.6,1.))-.018),min(length(d.yz-vec2(.2,.27))-.03,min(length(d.yz-vec2(.3,-.12))-.022,length(d.yz-vec2(-.12,-.3))-.026)));float s=smoothstep(.012,-.012,q);diffuseColor.rgb=mix(diffuseColor.rgb,hit.rgb,s*.94);orm.g=mix(orm.g,.2,s);}}`;
// Play's shade is very blue, which turns black cloth navy: take most of that color out of the light on players, like a camera would
const CALM = ['irradiance', 'iblIrradiance', 'radiance'].map((v) => `${v}=mix(vec3(dot(${v},vec3(.2126,.7152,.0722))),${v},.35);`).join('') + '\n#include <lights_fragment_end>';
// cloth is too rough to mirror the sky, so it's looked up once there instead of twice. A see-through marker hardly shows it, so that goes too, fading out on the way to 70% or it would flicker as the marker comes up
const SKY = 'iblIrradiance+=getIBLIrradiance(geometryNormal);vec3 dull=iblIrradiance*RECIPROCAL_PI;if(material.roughness>.8||opacity<=.7)radiance+=dull;else radiance+=mix(dull,getIBLRadiance(geometryViewDir,geometryNormal,material.roughness),min(1.,opacity/.3-.7/.3));';
// folds and gear shade each other from the sun too, which the game has no shadows for
const SHADE = THREE.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv ).r', 'orm.r') + '\nreflectedLight.directSpecular*=ambientOcclusion;reflectedLight.directDiffuse*=mix(1.,ambientOcclusion,.6);';
// Less work for the same look: the joints go in as numbers, not as a picture to look them up in (no point follows more than three), and every picture shares one set of places
const BEND = { skinning_pars_vertex: 'uniform mat4 bindMatrixInverse,joints[16];', skinning_vertex: 'transformed=(J*vec4(transformed,1.)).xyz;', skinnormal_vertex: 'objectNormal=mat3(J)*objectNormal;',
  skinbase_vertex: `mat4 J=bindMatrixInverse*(${['x', 'y', 'z'].map((v) => `joints[int(skinIndex.${v})]*skinWeight.${v}`).join('+')});` };
const PLACES = 'varying vec2 vMapUv;\n#define vNormalMapUv vMapUv\n#define vAoMapUv vMapUv\n';
// teammates and opponents each get their own skin and headwrap; you keep the first
const SKIN = [[1, 1, 1], [.5, .4, .35], [.86, .78, .72], [.3, .23, .2], [1.04, .98, .95]], WRAP = [[1, 1, 1], [.07, .07, .08], [1.15, 1.2, 1.3], [.5, .52, .56], [.75, .7, .12]];
/** Which of a player to draw: 0 all of them, 1 just the marker, 2 all but the marker. */
export const PART = { value: 0 };
function wear(base: Look, dyed: boolean, kit: string, who: number, tag: THREE.Texture, hit = new THREE.Vector4(), joints?: { value: unknown }) {
  const m = base.clone(), own = { label: { value: tag }, kit: { value: new THREE.Color(dyed ? kit : '#fff') }, skin: { value: SKIN[who % 5] }, wrap: { value: WRAP[who % 5] }, hit: { value: hit }, part: PART, ...(joints && { joints }) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = 'uniform float part;attribute vec2 uv1;varying vec2 vTag;varying vec3 vRest;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvTag=uv1;vRest=position;\n#ifdef USE_SKINNING\nif(skinIndex.x>1.)vRest.x=9.;\n#endif');
    for (const [k, v] of Object.entries(BEND)) s.vertexShader = s.vertexShader.replace(`#include <${k}>`, `#ifdef USE_SKINNING\n${v}\n#endif`);
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n#ifdef USE_SKINNING\nif(part!=0.&&(part==1.)!=(skinIndex.x==${B.gun}.))gl_Position=vec4(2.,2.,2.,1.);\n#endif`);
    s.fragmentShader = HEAD + s.fragmentShader.replace('#include <uv_pars_fragment>', PLACES).replace('#include <clipping_planes_fragment>', 'if(opacity<0.){gl_FragColor=vec4(0.);return;}') // depth only: skip the rest
     .replace('#include <map_fragment>', '#include <map_fragment>\n' + DYE + INK).replace('#include <lights_fragment_maps>', SKY).replace('#include <lights_fragment_end>', CALM).replace('#include <aomap_fragment>', SHADE).replace('#include <opaque_fragment>', 'gl_FragColor=vec4(outgoingLight,diffuseColor.a);') // so your own marker can turn see-through on the same shader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*orm.g;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*orm.b;');
  };
  m.blending = THREE.NoBlending; // same picture as the usual, but solid and see-through then share one shader
  m.customProgramCacheKey = () => 'player'; // one shader for everyone, your own arms, and the pod: a phone needs a while to get each one ready
  return m;
}

export const rest = (b: number) => new THREE.Vector3().setFromMatrixPosition(REST[b].clone().invert());
/** A team's colors: the jersey, and the paint that marks them when they're out. */
export interface Kit { j: string; hit: string }
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
/** What's on the jersey: UPRISING on the back unless there's a name, and no number unless there is one. `jersey` picks UJ-A or UJ-B, once outfit() in model.ts has its pictures. */
export interface Print { name?: string; number?: string; jersey?: 'A' | 'B' }
/** The same shape with both gloves' triangles turned around, for when the gloves are mirrored. */
const turned = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
function lefty(g: THREE.BufferGeometry) {
  let o = turned.get(g);
  if (!o) {
    const ix = g.index!.clone(), joint = g.getAttribute('skinIndex');
    for (let i = 0; i < ix.count; i += 3) if ([B.handR, B.handL].includes(joint.getX(ix.getX(i)))) { const b = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, b); }
    o = new THREE.BufferGeometry(); Object.assign(o.attributes, g.attributes); o.setIndex(ix); turned.set(g, o);
  }
  return o;
}
/** One player. Side 0 wears Uprising's jersey, and side 1 wears any color. `who` picks their skin and headwrap. */
export class Player {
  private step = 0;
  private left = false;
  private readonly hit = new THREE.Vector4();
  readonly mesh: THREE.SkinnedMesh;
  constructor(kit: Kit, who: number, side: number, print: Print = {}, private readonly own = false) {
    const opp = side === 1, j = worn(print.jersey), tag = label(opp ? 'A' : j, (print.name ?? (opp ? '' : 'UPRISING')).toUpperCase(), (print.number ?? '').toUpperCase());
    const bones = REST.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; }), all16 = new THREE.Skeleton(bones, REST);
    this.mesh = new THREE.SkinnedMesh((own ? src.own : src.near).geometry, wear(opp ? looks.any! : (own ? ownLooks : looks)[j]!, opp, kit.j, who, tag, this.hit, { get value() { return all16.boneMatrices; } }));
    const c = new THREE.Color(kit.hit); this.hit.set(c.r, c.g, c.b, 0);
    this.mesh.add(...bones); this.mesh.bind(all16, new THREE.Matrix4());
    if (own) this.mesh.frustumCulled = false;
    else this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.5, 0), 6);
  }
  private shape() { const g = (this.own ? src.own : [src.near, src.far, src.tiny][this.step]).geometry; this.mesh.geometry = this.left ? lefty(g) : g; }
  /** How much detail to draw: 0 up close, 1 from farther away, and 2 from across the field. */
  far(step: number) { if (step !== this.step) { this.step = step; this.shape(); } }
  /** Whether the marker is held left-handed. */
  swap(on: boolean) { if (on !== this.left) { this.left = on; this.shape(); this.out(this.hit.w !== 0); } }
  /** Shows the paint that got them, on the side their marker doesn't cover. */
  out(on: boolean) { this.hit.w = on ? (this.left ? -1 : 1) : 0; }
  /** `deep` squeezes it front to back. */
  set(b: number, at: V3, up: V3, ahead: V3, deep = 1) {
    Y.set(...up).normalize(); X.set(...ahead); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y); X.multiplyScalar(deep);
    this.place(b, M.makeBasis(X, Y, Z).setPosition(...at));
  }
  place(b: number, m: THREE.Matrix4) { this.mesh.skeleton.bones[b].matrix.copy(m); }
  carry(b: number, p: THREE.Vector3): V3 { return X.copy(p).applyMatrix4(REST[b]).applyMatrix4(this.mesh.skeleton.bones[b].matrix).toArray() as V3; }
  dispose() { this.mesh.skeleton.dispose(); }
}

// ---- hands
// The right glove is closed around the grip, and the left one around the foregrip. Shooting left-handed, those two gloves
// swap arms as a mirror image, so the whole hold flips, while the marker and everything printed stay the right way round.
const G0 = REST[B.gun], FLIP = new THREE.Matrix4().makeScale(1, 1, -1);
const info = all.parser.json.extras as { wristR: V3; wristL: V3; fingersL: V3; palmL: V3; fore: V3; pod: { start: number; count: number } };
const spot = (v: V3) => new THREE.Vector3(...v).applyMatrix4(G0), way = (v: V3) => new THREE.Vector3(...v).transformDirection(G0);
const WRIST = { grip: spot(info.wristR), fore: spot(info.wristL) };
const frame = (at: THREE.Vector3, f: THREE.Vector3, p: THREE.Vector3) => { const x = f.clone().normalize(), y = p.clone().addScaledVector(x, -p.dot(x)).normalize(); return new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)).setPosition(at); };
const mir = (v: THREE.Vector3) => v.clone().setZ(-v.z);
const FREE = { L: frame(WRIST.fore, way(info.fingersL), way(info.palmL)).invert(), R: frame(mir(WRIST.fore), mir(way(info.fingersL)), mir(way(info.palmL))).invert() };
/** Puts a hand on the marker (`grip` or `fore`), and gives back where its wrist is. */
export function hold(w: Player, right: boolean, where: 'grip' | 'fore', gun: THREE.Matrix4): V3 {
  const swap = right !== (where === 'grip');
  w.swap(swap);
  w.place(where === 'grip' ? B.handR : B.handL, swap ? M.multiplyMatrices(gun, FLIP) : gun);
  return (swap ? mir(WRIST[where]) : WRIST[where].clone()).applyMatrix4(gun).toArray() as V3;
}
const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), S = new THREE.Vector3();
/**
 * Puts the hand that isn't on the grip anywhere: the frame is at the wrist, x along the knuckles, y out of the palm.
 * With `gun`, `k` is how far it has gone from the foregrip (0) to there (1).
 */
export function put(w: Player, right: boolean, at: THREE.Matrix4, gun?: THREE.Matrix4, k = 1): V3 {
  M.multiplyMatrices(at, right ? FREE.R : FREE.L);
  if (gun && k < 1) { M.decompose(P1, Q1, S); gun.decompose(P0, Q0, S); M.compose(P0.lerp(P1, k), Q0.slerp(Q1, k), ONE); }
  const wrist = (right ? mir(WRIST.fore) : WRIST.fore.clone()).applyMatrix4(M).toArray() as V3;
  w.place(B.handL, right ? M.multiply(FLIP) : M);
  return wrist;
}
export const at = (p: V3, f: V3, palm: V3) => frame(new THREE.Vector3(...p), new THREE.Vector3(...f), new THREE.Vector3(...palm));

// ---- the pod you load: one off the pack, standing on its lid
const PG = src.near.geometry, FORE = info.fore ? spot(info.fore) : new THREE.Vector3();
export function pod() {
  const { start, count } = info.pod, ix = PG.index!, ids = new Map<number, number>(), tri: number[] = [];
  for (let i = 0; i < count * 3; i++) { const v = ix.getX(start * 3 + i); if (!ids.has(v)) ids.set(v, ids.size); tri.push(ids.get(v)!); }
  const pick = (n: string, size: number) => { const a = PG.getAttribute(n), o = new Float32Array(ids.size * size); for (const [v, i] of ids) for (let k = 0; k < size; k++) o[i * size + k] = a.getComponent(v, k); return new THREE.BufferAttribute(o, size); };
  const g = new THREE.BufferGeometry(); for (const [n, size] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['skinIndex', 4], ['skinWeight', 4]] as const) g.setAttribute(n, pick(n, size)); g.setIndex(tri);
  // stand it up: the lid is its wide end
  const p = g.getAttribute('position') as THREE.BufferAttribute, mid = new THREE.Vector3(), a = new THREE.Vector3(), far = new THREE.Vector3();
  g.computeBoundingBox(); g.boundingBox!.getCenter(mid);
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i).sub(mid); if (a.lengthSq() > far.lengthSq() && a.y > 0) far.copy(a); }
  g.translate(-mid.x, -mid.y, -mid.z); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(far.normalize(), new THREE.Vector3(0, 1, 0)));
  // it has joints that never move, only so it can share the players' shader. It counts as part of the marker, for PART
  const joint = g.getAttribute('skinIndex'); for (let i = 0; i < joint.count; i++) joint.setX(i, B.gun);
  const still = new THREE.Skeleton(REST.map(() => new THREE.Bone()), REST.map(() => new THREE.Matrix4())), m = new THREE.SkinnedMesh(g, wear(looks[worn()]!, false, '#fff', 0, label('A', '', ''), undefined, { get value() { return still.boneMatrices; } }));
  m.bindMode = THREE.DetachedBindMode; // its joints stay put, so it has to go where it's placed
  m.bind(still, new THREE.Matrix4()); m.frustumCulled = false;
  return m;
}
/** Closes the free hand around a pod held at `at`: down by the opening, thumb at the lid, and the palm away from you. */
const GRIP = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI, -.3, -.14, 'YZX')).setPosition(0, -.2, 0);
export function holdPod(w: Player, right: boolean, at: THREE.Matrix4): V3 {
  const m = at.clone();
  if (right) m.multiply(FLIP);
  m.multiply(GRIP).multiply(M.makeTranslation(-FORE.x, -FORE.y, -FORE.z));
  w.place(B.handL, m);
  return WRIST.fore.clone().applyMatrix4(m).toArray() as V3;
}
