import * as THREE from 'three';
import { FIELD_LENGTH, FIELD_WIDTH } from './types.ts';

// The lit safe ground that Walk and Play share: bright where no opp could see you. Each works out for itself where they
// could: Walk in sightPaint.ts, and Play in game.js. There was a black fog look too, until Goldy threw it out of 3D (Dec 30).

/** The lit look, for a picture with green = they'd see your head and red = they'd see your body too. `dim` also lights, a
 * little, the ground where only your head shows. `rim` is how far out the white line starts, from 0 to .5. Halfway up each
 * edge in the picture is exact; the white line lies just outside it, on safe ground. */
export function litMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, dim: { value: 0 }, rim: { value: 0.12 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float dim, rim; varying vec2 vUv;
void main() {
  vec2 m = texture2D(map, vUv).rg;
  float soft = clamp(fwidth(m.g), .02, .3), head = smoothstep(.5 - soft, .5 + soft, m.g), body = smoothstep(.4, .6, m.r);
  float line = smoothstep(rim - soft, rim + soft, m.g) * (1. - head);
  gl_FragColor = vec4(mix(vec3(.62, .93, .42), vec3(1.), line), max(mix((1. - body) * dim, .62, 1. - head), line * .95));
}`,
  });
}

/** A flat sheet over the whole field. */
export const litSheet = (): THREE.BufferGeometry => new THREE.PlaneGeometry(FIELD_LENGTH, FIELD_WIDTH).rotateX(-Math.PI / 2);
