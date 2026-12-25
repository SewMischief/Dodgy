// Play controls: two styles Goldy can switch between (kept on this device).
//  - 'smooth' (default): nipplejs stick and a camera-controls follow camera.
//  - 'classic': the hand-made stick and camera from PR 90, exactly as before.
// The two libraries load only when Play starts in the smooth style.

export type ControlStyle = 'smooth' | 'classic';
const KEY = 'dodgy.playControlStyle';

export function loadControlStyle(): ControlStyle {
  try {
    return localStorage.getItem(KEY) === 'classic' ? 'classic' : 'smooth';
  } catch {
    return 'smooth';
  }
}
export function saveControlStyle(s: ControlStyle) {
  try {
    localStorage.setItem(KEY, s);
  } catch {
    /* private mode: just this visit */
  }
}

/** Through the player's eyes (default), or from behind them. Kept on this device. */
export type PlayView = 'eyes' | 'behind';
const VIEW_KEY = 'dodgy.playView';

export function loadPlayView(): PlayView {
  try {
    return localStorage.getItem(VIEW_KEY) === 'behind' ? 'behind' : 'eyes';
  } catch {
    return 'eyes';
  }
}
export function savePlayView(v: PlayView) {
  try {
    localStorage.setItem(VIEW_KEY, v);
  } catch {
    /* private mode: just this visit */
  }
}

/** camera-controls smooth time (seconds): how long the follow camera takes to catch up. Shorter in Eyes, so aiming stays crisp. */
export const CAM_SMOOTH = { behind: 0.1, eyes: 0.05 } as const;
