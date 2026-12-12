// The animated Play player: Quaternius's free mannequin (CC0, Universal Animation Library 1 and 2) with 14 moves.
// The model file (public/play/player.glb, about 220 KB) loads only when Play opens.
// Moves kept (Goldy's picks, Dec 12): idle, walk, jog, sprint, crouch, crouch walk, aim up / level / down, hit,
// slide in / slide / slide out (baseball slide), and lie (shown face down for prone).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Act, Pose } from './move';
import { makeMarker } from './marker3d';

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

function makeKit(src: THREE.Object3D, clips: THREE.AnimationClip[]): AvatarKit {
  const byName = new Map(clips.map((c) => [c.name, c]));
  // Aim poses move only the upper body, so the legs keep running under them.
  const aimClips = new Map<string, THREE.AnimationClip>();
  for (const n of AIMS) {
    const c = byName.get(n);
    if (c) aimClips.set(n, new THREE.AnimationClip(n, c.duration, c.tracks.filter((t) => UPPER.has(t.name.split('.')[0]))));
  }
  // The model's own height (meters) in its first pose, to size it to the player.
  const box = new THREE.Box3().setFromObject(src);
  const modelH = Math.max(0.1, box.max.y - box.min.y);

  return {
    make(heightFt, color) {
      const root = cloneSkinned(src) as THREE.Group;
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
      root.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (m.isMesh) {
          m.material = mat;
          m.castShadow = false;
          // Skinned bodies move past their first-pose bounds.
          m.frustumCulled = false;
        }
      });
      // group: placed and turned by the game. body: scaled to feet and turned so the model faces forward.
      // flip: turns the face-up lying pose face down for prone.
      const group = new THREE.Group();
      const flip = new THREE.Group();
      const body = new THREE.Group();
      body.scale.setScalar(heightFt / modelH);
      body.rotation.y = Math.PI;
      flip.add(root);
      body.add(flip);
      group.add(body);
      group.rotation.order = 'YXZ';
      group.visible = false;

      const bone = (n: string) => root.getObjectByName(n) as THREE.Bone | undefined;
      const hand = bone('hand_r');
      const spine = bone('spine_01');
      const marker = makeMarker();
      marker.scale.setScalar(1.15);
      group.add(marker);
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
      const groupInv = new THREE.Matrix4();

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
          const key = `${main}|${s.pose}|${p.toFixed(3)}|${s.lean.toFixed(3)}`;
          if (moving || key !== lastKey) still = 0;
          else still += dt;
          lastKey = key;
          const busy = still < 0.4;
          if (!busy) return false;
          mixer.update(dt);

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
          if (spine && s.lean && !lying) {
            group.updateMatrixWorld(true);
            fwdAxis.set(0, 0, -1).applyQuaternion(group.quaternion);
            spine.parent!.getWorldQuaternion(parentQ);
            fwdAxis.applyQuaternion(parentQ.invert());
            spine.quaternion.premultiply(qTmp.setFromAxisAngle(fwdAxis, -s.lean));
          }
          // The marker sits in the right hand and points where you aim (held out past the head when lying down).
          group.updateMatrixWorld(true);
          if (lying) marker.position.set(0.6 * heightFt / 6, 0.5, -3.9 * heightFt / 6);
          else if (hand) {
            hand.getWorldPosition(handPos);
            groupInv.copy(group.matrixWorld).invert();
            handPos.applyMatrix4(groupInv);
            marker.position.copy(handPos);
          }
          // The marker model points along +x; turn it to face forward (-z) and tilt it with the aim.
          marker.rotation.set(0, Math.PI / 2, lying ? 0 : s.pitch, 'YZX');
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
        },
      };
      return av;
    },
  };
}
