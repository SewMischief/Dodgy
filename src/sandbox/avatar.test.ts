import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { makeKit } from './avatar.ts';

const file = readFileSync(new URL('../../public/play/player.glb', import.meta.url));
const model = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '');
const kit = makeKit(model.scene, model.animations);
type Pose = 'stand' | 'crouch';

/** A player who has held a lean (radians, positive = right) for `seconds`, facing `yaw`. */
function leaning(pose: Pose, lean: number, seconds: number, yaw = 0) {
  const av = kit.make(6, 0x2f7de1);
  av.group.rotation.y = yaw;
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  for (let t = 0; t < seconds; t += 1 / 60) av.update(1 / 60, { speed: 0, pose, act: 'move', actT: 0, pitch: 0, lean, lefty: lean < 0 });
  av.group.updateMatrixWorld(true);
  const at = (n: string) => av.group.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
  const up = at('neck_01').sub(at('pelvis'));
  /** How far a spot is to the player's right, in feet. */
  const side = (n: string) => at(n).dot(right);
  return { tip: Math.atan2(up.dot(right), up.y), muzzle: side('muzzle'), head: side('Head'), eyes: at('Head').y };
}

test('a held lean tips the player to that side and stays put, instead of folding over (Goldy, Dec 22)', () => {
  for (const pose of ['stand', 'crouch'] as const) {
    for (const yaw of [0, 2]) {
      for (const lean of [-0.52, 0.52]) {
        const early = leaning(pose, lean, 0.5, yaw);
        const late = leaning(pose, lean, 4, yaw);
        const name = `${pose} ${lean < 0 ? 'left' : 'right'}`;
        assert.ok(late.tip * Math.sign(lean) > 0.15 && Math.abs(late.tip) < 0.8, `${name}: tips ${late.tip.toFixed(2)}`);
        assert.ok(Math.abs(late.tip - early.tip) < 0.1, `${name}: drifts from ${early.tip.toFixed(2)} to ${late.tip.toFixed(2)}`);
        assert.ok(late.eyes > (pose === 'stand' ? 4.3 : 2.8), `${name}: head at ${late.eyes.toFixed(2)} ft`);
      }
    }
  }
});

test('leaning left shoots left-handed: an exact mirror of leaning right', () => {
  for (const pose of ['stand', 'crouch'] as const) {
    const l = leaning(pose, -0.52, 2), r = leaning(pose, 0.52, 2);
    for (const k of ['tip', 'muzzle', 'head'] as const) assert.ok(Math.abs(l[k] + r[k]) < 0.01, `${pose} ${k}: ${l[k].toFixed(2)} vs ${r[k].toFixed(2)}`);
    assert.ok(Math.abs(l.eyes - r.eyes) < 0.01);
    assert.ok(r.muzzle > 0.3 && l.muzzle < -0.3, `${pose}: the marker is on the leaning side`);
  }
});
