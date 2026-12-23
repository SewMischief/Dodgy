import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { MUZZLE, POSE_CYCLE, STANCE, disposeFigure, eyeFor, makeFigure, poseAt } from './figure3d.ts';

/** The middle height of the goggle lens (the only orange on a player). */
function lensHeight(g: THREE.Group): number {
  const geo = (g.getObjectByName('upper') as THREE.Mesh).geometry;
  const pos = geo.attributes.position, col = geo.attributes.color;
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (col.getX(i) > 0.4 && col.getX(i) > col.getZ(i) * 3) {
      low = Math.min(low, pos.getY(i));
      high = Math.max(high, pos.getY(i));
    }
  }
  return (low + high) / 2;
}

test('the player looks out from the height sight lines use, in every stance and size', () => {
  for (const h of [5, 6, 7]) {
    for (const pose of POSE_CYCLE) {
      const g = makeFigure(h, pose);
      assert.ok(Math.abs(lensHeight(g) - eyeFor(h, pose)) < 0.12, `${pose} at ${h} ft: ${lensHeight(g).toFixed(2)} vs ${eyeFor(h, pose).toFixed(2)}`);
      disposeFigure(g);
    }
  }
});

test('the player stands on the ground, not in it, and is as tall as they say', () => {
  for (const pose of POSE_CYCLE) {
    const g = makeFigure(6, pose);
    const box = new THREE.Box3();
    for (const n of ['legs', 'upper']) box.union(new THREE.Box3().setFromObject(g.getObjectByName(n)!));
    assert.ok(box.min.y > -0.08 && box.min.y < 0.12, `${pose} feet at ${box.min.y.toFixed(2)}`);
    if (pose === 'standing') assert.ok(Math.abs(box.max.y - 6) < 0.12, `standing ${box.max.y.toFixed(2)} ft tall`);
    disposeFigure(g);
  }
});

test('Shot sim picks the stance that holds a barrel, or a chest, at that height', () => {
  for (const pose of POSE_CYCLE) assert.equal(poseAt(STANCE[pose].gun[1] + MUZZLE[1], 'gun'), pose);
  assert.equal(poseAt(3, 'chest'), 'crouch');
  assert.equal(poseAt(5, 'chest'), 'standing');
});
