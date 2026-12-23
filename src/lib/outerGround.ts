import * as THREE from 'three';
import { FIELD_LENGTH, FIELD_WIDTH } from './types.ts';

/** Feet of turf drawn around the lines. */
export const FIELD_PAD = 10;

/** The grass around the field, with a hole exactly where the field goes: two layers of grass would show through each other. */
export function outerGround(size = 1200): THREE.BufferGeometry {
  const rect = (w: number, h: number) => [new THREE.Vector2(-w / 2, -h / 2), new THREE.Vector2(w / 2, -h / 2), new THREE.Vector2(w / 2, h / 2), new THREE.Vector2(-w / 2, h / 2)];
  const shape = new THREE.Shape(rect(size, size));
  shape.holes.push(new THREE.Path(rect(FIELD_LENGTH + FIELD_PAD * 2, FIELD_WIDTH + FIELD_PAD * 2)));
  const geo = new THREE.ShapeGeometry(shape);
  // The grass picture spreads over the whole square, as on a plain one.
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / size + 0.5, uv.getY(i) / size + 0.5);
  return geo;
}
