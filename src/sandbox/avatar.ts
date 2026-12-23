// The animated Play player: our paintballer (lib/figure3d.ts) on the skeleton of Quaternius's free Universal Animation
// Library 1 and 2 (CC0), with 14 moves. The moves (public/play/player.glb, about 140 KB) load only when Play opens.
// Moves kept (Goldy's picks, Dec 12): idle, walk, jog, sprint, crouch, crouch walk, aim up / level / down, hit,
// slide in / slide / slide out (baseball slide), and lie (shown face down for prone).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Act, Pose } from './move.ts';
import { HOLD, SUIT, joint, merge, outfit, type Part } from '../lib/figure3d.ts';
import { makeMarker } from './marker3d.ts';

/** What the body is doing this frame. */
export interface AvatarInput {
  /** Running speed, feet per second. */
  speed: number;
  pose: Pose;
  act: Act;
  /** Seconds into a slide or dive. */
  actT: number;
  /** Aim up (+) or down (-), radians. */
  pitch: number;
  /** Upper body tip to the side, radians (positive = right). */
  lean: number;
  /** Holding the marker left-handed (leaning left): the whole player is mirrored. */
  lefty?: boolean;
}

export interface Avatar {
  /** Place and turn this; it faces where the camera faces when rotation.y = yaw. */
  group: THREE.Group;
  muzzle: THREE.Object3D;
  /** Moves the body on. Returns true while something is still moving (so the view needs drawing). */
  update(dt: number, s: AvatarInput): boolean;
  /** A flinch when a ball hits. */
  hit(): void;
  /** Sets the suit color. */
  tint(color: number): void;
  dispose(): void;
}

export interface AvatarKit {
  make(heightFt: number, color: number): Avatar;
}

const UPPER = new Set(['spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r']);
const LOOPS = ['idle', 'walk', 'jog', 'sprint', 'crouch', 'crouchWalk', 'slide'] as const;
const ONCE = ['slideIn', 'slideOut', 'hit'] as const;
const AIMS = ['aimUp', 'aim', 'aimDown'] as const;

let kit: Promise<AvatarKit> | null = null;

/** Loads the model once. Call when Play opens. */
export function loadAvatars(): Promise<AvatarKit> {
  if (!kit) {
    kit = (async () => {
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const gltf = await loader.loadAsync(import.meta.env.BASE_URL + 'play/player.glb');
      return makeKit(gltf.scene, gltf.animations);
    })();
    kit.catch(() => (kit = null));
  }
  return kit;
}

/** The skeleton's meters for one foot of a 6 ft person (it stands 1.8286 m tall). */
const UNIT = 1.8286 / 6;
/** The bones that carry the outfit. */
const BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', ...['_l', '_r'].flatMap((s) => ['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot'].map((b) => b + s))];

/** Feet for a 6 ft person facing +x (the outfit) to the model's own space (it faces +z), without the size. */
const TURN = new THREE.Matrix4().makeRotationY(-Math.PI / 2);

/** Which bones carry a piece of the outfit at `t` of the way along it: [bone, bone after it, how far over to the second]. */
function carriedBy(part: Part, t: number): [string, string, number] {
  const s = part.endsWith('L') ? '_l' : '_r';
  const over = (a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);
  if (part.startsWith('leg')) return ['thigh' + s, 'calf' + s, over(0.42, 0.58)];
  if (part.startsWith('shoe')) return ['foot' + s, 'foot' + s, 0];
  if (part.startsWith('arm')) return t < 0.3 ? ['clavicle' + s, 'upperarm' + s, over(0, 0.22)] : ['upperarm' + s, 'lowerarm' + s, over(0.42, 0.58)];
  if (part.startsWith('glove')) return ['hand' + s, 'hand' + s, 0];
  if (part === 'pelvis') return ['pelvis', 'spine_01', over(0.5, 1)];
  if (part === 'pack') return ['spine_01', 'spine_01', 0];
  if (part === 'neck') return ['neck_01', 'Head', over(0.3, 1)];
  if (part === 'head') return ['Head', 'Head', 0];
  return t < 0.35 ? ['spine_01', 'spine_02', over(0.1, 0.35)] : ['spine_02', 'spine_03', over(0.35, 0.65)];
}

/** The outfit for one team color, cut to the model's skeleton in its first pose. */
function dress(src: THREE.Object3D, team: THREE.Color): THREE.BufferGeometry {
  const toFeet = TURN.clone().invert();
  const at = (n: string) => src.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()).applyMatrix4(toFeet).divideScalar(UNIT);
  const pair = (f: (s: string) => THREE.Vector3): [THREE.Vector3, THREE.Vector3] => [f('_l'), f('_r')];
  const neck = at('neck_01');
  const pieces = outfit({
    hips: at('pelvis'), neck,
    eye: at('Head').add(new THREE.Vector3(0.2, 0.36, 0)),
    shoulder: pair((s) => at('upperarm' + s)), elbow: pair((s) => at('lowerarm' + s)),
    hand: pair((s) => at('hand' + s).lerp(at('lowerarm' + s), -0.3)),
    hip: pair((s) => at('thigh' + s)), knee: pair((s) => at('calf' + s)), ankle: pair((s) => at('foot' + s)),
    toe: pair((s) => at('ball' + s).sub(at('foot' + s)).setY(0)),
  }, team);
  const slot = new Map(BONES.map((n, i) => [n, i]));
  for (const { part, geo } of pieces) {
    const n = geo.attributes.position.count;
    const { rings, around } = geo.userData;
    const index = new Uint16Array(n * 4);
    const weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const ring = rings ? (i < (rings + 1) * around ? Math.floor(i / around) / rings : i - (rings + 1) * around) : 0;
      const [a, b, k] = carriedBy(part, ring);
      index[i * 4] = slot.get(a)!;
      index[i * 4 + 1] = slot.get(b)!;
      weight[i * 4] = 1 - k;
      weight[i * 4 + 1] = k;
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  }
  return merge(pieces.map((p) => p.geo)).scale(UNIT, UNIT, UNIT).applyMatrix4(TURN);
}

export function makeKit(src: THREE.Object3D, clips: THREE.AnimationClip[]): AvatarKit {
  const byName = new Map(clips.map((c) => [c.name, c]));
  // Aim poses move only the upper body, so the legs keep running under them.
  const aimClips = new Map<string, THREE.AnimationClip>();
  for (const n of AIMS) {
    const c = byName.get(n);
    if (c) aimClips.set(n, new THREE.AnimationClip(n, c.duration, c.tracks.filter((t) => UPPER.has(t.name.split('.')[0]))));
  }
  // The player wears the same outfit as the still figure (figure3d.ts), made once per team color and shared.
  src.updateMatrixWorld(true);
  const dressed = new Map<number, THREE.BufferGeometry>();

  return {
    make(heightFt, color) {
      let suit = dressed.get(color);
      if (!suit) dressed.set(color, (suit = dress(src, new THREE.Color(color))));
      const root = cloneSkinned(src) as THREE.Group;
      root.updateMatrixWorld(true);
      const mat = SUIT.clone();
      const player = new THREE.SkinnedMesh(suit, mat);
      // Skinned bodies move past their first-pose bounds.
      player.frustumCulled = false;
      root.add(player);
      player.bind(new THREE.Skeleton(BONES.map((n) => root.getObjectByName(n) as THREE.Bone)));
      // group: placed and turned by the game. body: scaled to feet and turned so the model faces forward.
      // flip: turns the face-up lying pose face down for prone.
      const group = new THREE.Group();
      const flip = new THREE.Group();
      const body = new THREE.Group();
      body.scale.setScalar(heightFt / (6 * UNIT));
      body.rotation.y = Math.PI;
      flip.add(root);
      body.add(flip);
      // side: the player and marker, flipped left to right when shooting left-handed.
      const side = new THREE.Group();
      side.add(body);
      group.add(side);
      group.rotation.order = 'YXZ';
      group.visible = false;

      const bone = (n: string) => root.getObjectByName(n) as THREE.Bone | undefined;
      const hand = bone('hand_r');
      const spine = bone('spine_01');
      const marker = makeMarker(color);
      marker.scale.setScalar(heightFt / 6);
      side.add(marker);
      const muzzle = marker.getObjectByName('muzzle')!;

      const mixer = new THREE.AnimationMixer(root);
      const act = new Map<string, THREE.AnimationAction>();
      for (const n of [...LOOPS, ...ONCE, 'lie']) {
        const c = byName.get(n);
        if (!c) continue;
        const a = mixer.clipAction(c);
        if ((ONCE as readonly string[]).includes(n)) {
          a.setLoop(THREE.LoopOnce, 1);
          a.clampWhenFinished = true;
        }
        a.enabled = true;
        a.setEffectiveWeight(0);
        act.set(n, a);
      }
      const lie = act.get('lie');
      if (lie) lie.timeScale = 0; // the first frame is the lying pose
      for (const [n, c] of aimClips) {
        const a = mixer.clipAction(c);
        a.timeScale = 0;
        a.setEffectiveWeight(0);
        act.set(n, a);
      }
      // Weights ease toward their goals for smooth changes between moves.
      const w = new Map<string, number>();
      const goal = new Map<string, number>();
      for (const n of act.keys()) w.set(n, 0);
      let main = 'idle';
      let hitT = -1;
      let slideState: 'none' | 'in' | 'loop' | 'out' = 'none';
      let slideOutT = 0;
      let still = 0;
      let lastKey = '';
      const fwdAxis = new THREE.Vector3();
      const qTmp = new THREE.Quaternion();
      const parentQ = new THREE.Quaternion();
      const handPos = new THREE.Vector3();
      const s6 = heightFt / 6;
      let hold = 0; // 1 = marker at the shoulder in both hands, 0 = carried in the right hand
      const arms = (['l', 'r'] as const).map((s) => ({ upper: bone('upperarm_' + s)!, lower: bone('lowerarm_' + s)!, hand: bone('hand_' + s)! }));
      const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), q2 = new THREE.Quaternion();
      /** Turns bone `b` so its child at `child` points at world spot `to`, by `k` (0 to 1). */
      const point = (b: THREE.Bone, child: THREE.Object3D, to: THREE.Vector3, k: number) => {
        b.getWorldPosition(A);
        child.getWorldPosition(B).sub(A).normalize();
        C.copy(to).sub(A).normalize();
        qTmp.setFromUnitVectors(B, C);
        b.parent!.getWorldQuaternion(parentQ);
        q2.copy(parentQ).invert().multiply(qTmp).multiply(parentQ);
        qTmp.identity().slerp(q2, k);
        b.quaternion.premultiply(qTmp);
        b.updateMatrixWorld(true);
      };
      /** Puts both hands on the marker. */
      const grip = (k: number) => {
        marker.updateMatrixWorld(true);
        arms.forEach((a, i) => {
          const to = marker.localToWorld(HOLD[i].clone());
          const from = a.upper.getWorldPosition(new THREE.Vector3());
          const elbow = a.lower.getWorldPosition(new THREE.Vector3());
          const wrist = a.hand.getWorldPosition(new THREE.Vector3());
          // The glove reaches past the wrist.
          to.addScaledVector(C.copy(to).sub(from).normalize(), -0.2 * s6);
          const pole = new THREE.Vector3(i ? 0.8 : -0.5, -1, 0).applyQuaternion(group.quaternion);
          point(a.upper, a.lower, joint(from, to, from.distanceTo(elbow), elbow.distanceTo(wrist), pole), k);
          point(a.lower, a.hand, to, k);
        });
      };
      const groupInv = new THREE.Matrix4();
      // The bones that code turns after the moves are played, and how the moves left them. The mixer skips a bone whose
      // move didn't change since the last frame, so without putting them back each turn would stack on the one before.
      const turned = [...(spine ? [spine] : []), ...arms.flatMap((a) => [a.upper, a.lower])];
      const played = turned.map((b) => b.quaternion.clone());

      const start = (n: string) => {
        const a = act.get(n);
        if (!a) return;
        a.reset();
        a.play();
      };

      const av: Avatar = {
        group,
        muzzle,
        update(dt, s) {
          // Pick the main move.
          let next: string;
          if (s.act === 'slide') {
            if (slideState === 'none' || slideState === 'out') {
              slideState = 'in';
              start('slideIn');
            }
            const inA = act.get('slideIn');
            if (slideState === 'in' && inA && inA.time >= inA.getClip().duration - 0.02) {
              slideState = 'loop';
              start('slide');
            }
            next = slideState === 'in' ? 'slideIn' : 'slide';
          } else if (slideState === 'in' || slideState === 'loop') {
            slideState = 'out';
            slideOutT = 0;
            start('slideOut');
            next = 'slideOut';
          } else if (slideState === 'out' && slideOutT < 0.45 && s.pose === 'crouch') {
            slideOutT += dt;
            next = 'slideOut';
          } else {
            slideState = 'none';
            if (s.pose === 'prone' || s.act === 'dive') next = 'lie';
            else if (s.pose === 'crouch') next = s.speed > 0.6 ? 'crouchWalk' : 'crouch';
            else next = s.speed < 0.6 ? 'idle' : s.speed < 5 ? 'walk' : s.speed < 15.5 ? 'jog' : 'sprint';
          }
          if (next !== main) {
            const a = act.get(next);
            if (a && !a.isRunning() && !(ONCE as readonly string[]).includes(next)) a.play();
            main = next;
          }
          // Running moves keep pace with the real speed, so feet don't skate.
          const pace = (n: string, base: number) => {
            const a = act.get(n);
            if (a) a.timeScale = Math.max(0.5, Math.min(1.8, s.speed / base));
          };
          pace('walk', 3.6);
          pace('jog', 11);
          pace('sprint', 19);
          pace('crouchWalk', 4.5);

          // Aim pose on the upper body: on, except while sprinting, sliding, diving, or lying down.
          const lying = s.pose === 'prone' || s.act === 'dive';
          const aimOn = lying || s.act === 'slide' ? 0 : s.speed > 15.5 ? 0.35 : 4;
          const p = Math.max(-1, Math.min(1, s.pitch / 0.7));
          for (const n of act.keys()) goal.set(n, 0);
          goal.set(main, 1);
          goal.set('aimUp', aimOn * Math.max(0, p));
          goal.set('aim', aimOn * (1 - Math.abs(p)));
          goal.set('aimDown', aimOn * Math.max(0, -p));
          if (hitT >= 0) {
            hitT += dt;
            goal.set('hit', hitT < 0.25 ? 1.5 : Math.max(0, 1.5 - (hitT - 0.25) * 4));
            if (hitT > 0.7) hitT = -1;
          }
          // Ease the weights (about a sixth of a second for a change of move).
          let moving = s.speed > 0.05 || s.act !== 'move' || hitT >= 0 || slideState !== 'none';
          const k = 1 - Math.exp(-dt * 14);
          for (const [n, a] of act) {
            const g = goal.get(n) ?? 0;
            let v = w.get(n) ?? 0;
            if (Math.abs(g - v) > 0.002) {
              v += (g - v) * k;
              moving = true;
            } else v = g;
            w.set(n, v);
            a.setEffectiveWeight(v);
            if (v > 0 && !a.isRunning()) a.play();
            if (v === 0 && a.isRunning() && n !== main) a.stop();
          }
          // Hold still: stop animating after a moment, so the view stops redrawing.
          const key = `${main}|${s.pose}|${!!s.lefty}|${p.toFixed(3)}|${s.lean.toFixed(3)}`;
          if (moving || key !== lastKey) still = 0;
          else still += dt;
          lastKey = key;
          const busy = still < 0.4;
          if (!busy) return false;
          turned.forEach((b, i) => b.quaternion.copy(played[i]));
          mixer.update(dt);
          turned.forEach((b, i) => played[i].copy(b.quaternion));
          // Posed right-handed, then mirrored at the end.
          side.scale.x = 1;
          const lean = s.lefty ? -s.lean : s.lean;

          // Prone: the lying pose, turned face down, head forward. A dive tips in from leaning forward.
          if (lying) {
            // The lying move is face up with the head behind; half a turn about the side axis puts it face down, head forward.
            flip.rotation.set(Math.PI, 0, 0);
            flip.position.set(0, 0.24, 0);
            if (s.act === 'dive') group.rotation.x = -Math.max(0, 0.5 - s.actT * 1.6);
            else group.rotation.x = 0;
          } else {
            flip.rotation.set(0, 0, 0);
            group.rotation.x = 0;
          }
          // Lean: tip the upper body at the waist, legs planted.
          if (spine && lean && !lying) {
            group.updateMatrixWorld(true);
            fwdAxis.set(0, 0, -1).applyQuaternion(group.quaternion);
            spine.parent!.getWorldQuaternion(parentQ);
            fwdAxis.applyQuaternion(parentQ.invert());
            spine.quaternion.premultiply(qTmp.setFromAxisAngle(fwdAxis, lean));
          }
          // The marker (it points along +x) faces forward (-z) and tilts with the aim. Running flat out or sliding, it's
          // carried in the right hand; otherwise it's at the shoulder with both hands on it.
          group.updateMatrixWorld(true);
          marker.rotation.set(0, Math.PI / 2, lying ? 0 : s.pitch, 'YZX');
          const up = lying || (s.act !== 'slide' && slideState === 'none' && s.speed <= 15.5);
          hold += ((up ? 1 : 0) - hold) * k;
          if (Math.abs(hold - (up ? 1 : 0)) < 0.01) hold = up ? 1 : 0;
          groupInv.copy(group.matrixWorld).invert();
          if (hand) hand.getWorldPosition(handPos).applyMatrix4(groupInv);
          // Shouldered: a little in from the right shoulder, swinging up and down with the aim.
          const shoulder = arms[1].upper.getWorldPosition(new THREE.Vector3()).applyMatrix4(groupInv);
          const reach = 1.0 * s6;
          if (lying) shoulder.set(0.24 * s6, 0.42 * s6, shoulder.z - reach);
          else shoulder.add(B.set(-0.32 * s6, 0.12 * s6 + Math.sin(s.pitch) * reach, -Math.cos(s.pitch) * reach));
          marker.position.copy(handPos).lerp(shoulder, hold);
          if (hold) grip(hold);
          side.scale.x = s.lefty ? -1 : 1;
          return true;
        },
        hit() {
          hitT = 0;
          start('hit');
        },
        tint(c) {
          mat.color.setHex(c);
        },
        dispose() {
          mixer.stopAllAction();
          mat.dispose();
          player.skeleton.dispose();
          marker.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        },
      };
      return av;
    },
  };
}
