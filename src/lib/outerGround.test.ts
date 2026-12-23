import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FIELD_PAD, outerGround } from './outerGround.ts';
import { FIELD_LENGTH, FIELD_WIDTH } from './types.ts';

test('the outside grass stops at the field, so nothing shows through the turf (blocky grass, Dec 22)', () => {
  const ground = new THREE.Mesh(outerGround(), new THREE.MeshBasicMaterial());
  const hit = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, y, 10), new THREE.Vector3(0, 0, -1)).intersectObject(ground).length > 0;
  const w = FIELD_LENGTH / 2 + FIELD_PAD;
  const h = FIELD_WIDTH / 2 + FIELD_PAD;
  for (let x = -w + 1; x < w; x += 7) for (let y = -h + 1; y < h; y += 7) assert.ok(!hit(x, y), `grass under the field at ${x}, ${y}`);
  // No gap at the field's edge, and grass all the way out.
  for (const [x, y] of [[w + 0.01, 3], [-w - 0.01, -3], [5, h + 0.01], [-5, -h - 0.01], [w + 0.01, h + 0.01], [590, 590], [-590, 590]]) assert.ok(hit(x, y), `no grass at ${x}, ${y}`);
});
