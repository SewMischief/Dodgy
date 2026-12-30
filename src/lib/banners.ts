import * as THREE from 'three';
import { FIELD_LENGTH, FIELD_WIDTH } from './types.ts';

/**
 * Team and sponsor banners on the low boards around the 3D field (Goldy, Dec 22). Kept cheap on purpose: every logo
 * sits in one small picture (public/banners.webp) and the whole ring is one mesh, so it costs a single draw.
 * In Field Day too, though it's public: they're there to advertise (Goldy, Dec 22).
 */
const SHEET = { w: 1024, h: 690, tile: 96 };
/** Where each banner is in the picture: left, top, width. All are SHEET.tile tall. */
const SPOTS: Record<string, [number, number, number]> = {
  uprising: [860, 294, 150],
  uprisingSeattle: [282, 98, 260],
  findlay: [452, 0, 310],
  findlayPb: [0, 392, 150],
  eclipse: [152, 392, 150],
  eclipseRetro: [0, 294, 170],
  eclipseShoot: [0, 196, 240],
  eclipseStar: [671, 196, 180],
  eclipseGreen: [172, 294, 170],
  eclipseBlack: [853, 196, 160],
  dbsPark: [344, 294, 170],
  dbsShop: [516, 294, 170],
  dbsFace: [796, 98, 190],
  nwDark: [764, 0, 250],
  nwLight: [544, 98, 250],
  kc: [445.5, 392, 100],
  aka: [242, 196, 235],
  icd: [0, 0, 450],
  agd: [479, 196, 190],
  angel: [688, 294, 170],
  pbn: [304, 392, 139.5],
  wanted: [0, 98, 280],
  dirtyDan: [547.5, 392, 340],
  pbrack: [1, 490, 295],
  kinetic: [298, 490, 170],
  northernLights: [470, 490, 170],
  parkerBoyes: [642, 490, 100],
  moBettahs: [744, 490, 250],
  hormesis: [0, 588, 290],
};

/** Each side, left to right as seen from the field. Looks random, but it's fixed, so it's the same every time. */
export const SIDES = [
  'uprising eclipseRetro uprisingSeattle findlay uprising dbsPark eclipseShoot kc uprisingSeattle eclipseGreen findlayPb uprising eclipse nwDark dirtyDan kinetic uprising findlay nwLight dbsFace eclipseStar findlayPb dbsShop uprisingSeattle',
  'uprising eclipseRetro dbsPark uprisingSeattle eclipseGreen uprising aka icd agd angel pbn pbrack dbsFace findlayPb dirtyDan dbsShop eclipseStar parkerBoyes nwDark moBettahs findlay eclipse uprising',
  'uprising eclipseBlack dbsFace findlayPb uprisingSeattle eclipseRetro dbsPark uprising northernLights uprisingSeattle nwLight findlay eclipseStar uprising findlayPb dbsShop hormesis uprisingSeattle findlay',
  'eclipseGreen uprisingSeattle findlayPb eclipseShoot dbsFace uprising nwDark eclipseBlack parkerBoyes dbsPark kc eclipseRetro wanted uprising dirtyDan dbsShop uprisingSeattle eclipse findlayPb uprising',
].map((s) => s.split(' '));

/** Feet: banner height, its bottom edge, and the gap between banners. */
const TALL = 2.76;
const LOW = 0.12;
export const GAP = 1;
/** The boards stand 7 ft outside the lines; the banners hang just inside them, clear enough not to flicker from far up. */
const OUT = 7 - 0.35;

export const wide = (name: string) => (SPOTS[name][2] / SHEET.tile) * TALL;

export function bannerGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const x = FIELD_LENGTH / 2 + OUT;
  const z = FIELD_WIDTH / 2 + OUT;
  // Middle of each side, and which way is right for someone facing it from the field.
  const place = [
    { x: 0, z: -z, rx: 1, rz: 0 },
    { x: 0, z, rx: -1, rz: 0 },
    { x: -x, z: 0, rx: 0, rz: -1 },
    { x, z: 0, rx: 0, rz: 1 },
  ];
  SIDES.forEach((names, s) => {
    const p = place[s];
    let at = -(names.reduce((sum, n) => sum + wide(n) + GAP, 0) - GAP) / 2;
    for (const n of names) {
      const w = wide(n);
      const k = pos.length / 3;
      for (const [a, y] of [[at, LOW], [at + w, LOW], [at + w, LOW + TALL], [at, LOW + TALL]]) {
        pos.push(p.x + p.rx * a, y, p.z + p.rz * a);
        nor.push(-p.rz, 0, p.rx);
      }
      const [left, top, width] = SPOTS[n];
      const [u0, u1] = [left / SHEET.w, (left + width) / SHEET.w];
      const [v0, v1] = [1 - (top + SHEET.tile) / SHEET.h, 1 - top / SHEET.h];
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      at += w + GAP;
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

/** Hangs the banners once their picture is in (no picture, no banners). Returns the clean-up. */
export function addBanners(scene: THREE.Scene, onReady: () => void): () => void {
  const geo = bannerGeometry();
  const mat = new THREE.MeshLambertMaterial();
  let gone = false;
  const map = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'banners.webp', () => {
    if (gone) return;
    map.colorSpace = THREE.SRGBColorSpace;
    // Banners are mostly seen at a slant, down the wall; this keeps them readable.
    map.anisotropy = 4;
    mat.map = map;
    scene.add(new THREE.Mesh(geo, mat));
    onReady();
  });
  return () => {
    gone = true;
    geo.dispose();
    mat.dispose();
    map.dispose();
  };
}
