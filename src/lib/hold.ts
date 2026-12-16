// Press and hold (Goldy, Dec 15: bunker cards open on a hold, not a tap, to lower mistakes).
// Fires once the finger has stayed down HOLD_MS without sliding more than HOLD_SLOP pixels;
// lifting early or sliding (panning the field) cancels it.

export const HOLD_MS = 450;
export const HOLD_SLOP = 10;

export interface Hold {
  down(x: number, y: number): void;
  move(x: number, y: number): void;
  cancel(): void;
}

export function makeHold(onHold: () => void, ms = HOLD_MS, slop = HOLD_SLOP): Hold {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sx = 0;
  let sy = 0;
  const cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  return {
    down(x, y) {
      cancel();
      sx = x;
      sy = y;
      timer = setTimeout(() => {
        timer = undefined;
        onHold();
      }, ms);
    },
    move(x, y) {
      if (timer !== undefined && Math.hypot(x - sx, y - sy) > slop) cancel();
    },
    cancel,
  };
}
