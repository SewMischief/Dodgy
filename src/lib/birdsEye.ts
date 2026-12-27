/**
 * Bird's-eye framing. The camera looks straight down; on a tall screen (a phone held upright) the field turns to run
 * up the screen. The field is fitted into the clear band between the top row and the joystick, then moved up into
 * that band, so the joystick and height stick no longer cover the bottom of it (Field Day review FD-R4, Dec 19).
 */
export interface BirdsEyeBand {
  /** Pixels covered at the top (the mode bar) and bottom (the joystick and height stick). */
  top: number;
  bottom: number;
  /** Sideways screens (review RV2, Dec 22): pixels covered on the left by the joystick and height stick. */
  left?: number;
  /** The same on the right, with the sticks swapped. */
  right?: number;
}

export interface BirdsEyeFrame {
  /** Camera height in feet. */
  height: number;
  /** How far the field's middle sits above the screen's middle, in feet on the ground. */
  up: number;
  /** How far the field's middle sits right of the screen's middle, in feet on the ground (sideways only). */
  right: number;
}

export function birdsEyeFrame(w: number, h: number, fovDeg: number, length: number, width: number, band: BirdsEyeBand, minHeight: number): BirdsEyeFrame {
  const t = Math.tan((fovDeg * Math.PI) / 360);
  const aspect = w / h;
  const [across, down] = aspect < 1 ? [width, length] : [length, width];
  // The band only counts on a tall screen, where the controls sit under the field; never let it squeeze below half.
  const top = aspect < 1 ? band.top : 0;
  const bottom = aspect < 1 ? band.bottom : 0;
  const clear = Math.max(h / 2, h - top - bottom);
  // Sideways, the joystick and height stick sit at the lower left over the field: fit the field to the right of them
  // (or to the left, with the sticks swapped).
  const side = (px = 0) => (aspect < 1 ? 0 : Math.min(px, w / 3));
  const [left, right] = [side(band.left), side(band.right)];
  const clearW = w - left - right;
  // A little room around the field: less on a tall screen, where every pixel of width counts.
  const room = aspect < 1 ? 1.06 : 1.1;
  // Feet that fit on the whole screen height at camera height H are 2·H·t; the field's length must fit the clear part.
  const height = Math.max(minHeight, (down * room * h) / (2 * t * clear), (across * room * h) / (2 * t * clearW));
  const ftPerPx = (2 * height * t) / h;
  return { height, up: ((bottom - top) / 2) * ftPerPx, right: ((left - right) / 2) * ftPerPx };
}
