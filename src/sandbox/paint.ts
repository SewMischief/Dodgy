// The paint you carry in a round against opponents: a full hopper, and pods to top it up with. Pure, so it can be tested on its own.

export const HOPPER = 200;
export const POD = 140;
/** As many as the player wears on their back (figure3d's pod pack). */
export const PODS = 4;
/** How long a pod takes to pour in, seconds. */
export const LOAD_SECS = 1.7;
/** Fuller than this, there's no point in loading. */
const NEARLY = HOPPER - 10;

export interface Paint {
  hopper: number;
  pods: number;
  /** Seconds until the pod you're pouring is in, or 0. */
  loading: number;
}

export const fullPaint = (): Paint => ({ hopper: HOPPER, pods: PODS, loading: 0 });

export const canShoot = (p: Paint) => p.hopper > 0 && p.loading <= 0;
export const canLoad = (p: Paint) => p.pods > 0 && p.loading <= 0 && p.hopper < NEARLY;

/** On an iPhone there's no pods button: you load when you run dry, or tucked in behind a bunker once a whole pod fits. */
export const loadsItself = (p: Paint, tucked: boolean) => canLoad(p) && (p.hopper === 0 || (tucked && p.hopper <= HOPPER - POD));

/** Starts pouring a pod. False when you can't. */
export function startLoad(p: Paint): boolean {
  if (!canLoad(p)) return false;
  p.loading = LOAD_SECS;
  return true;
}

/** Pours for `dt` more seconds. Whatever doesn't fit in the hopper is lost, like dumping a pod in a match. */
export function stepLoad(p: Paint, dt: number) {
  if (p.loading <= 0) return;
  p.loading = Math.max(0, p.loading - dt);
  if (p.loading > 0) return;
  p.pods--;
  p.hopper = Math.min(HOPPER, p.hopper + POD);
}

/** How far the marker is tipped to load, 0 to 1 and back. */
export const loadTilt = (p: Paint | null) => (p && p.loading > 0 ? Math.sin((1 - p.loading / LOAD_SECS) * Math.PI) : 0);
