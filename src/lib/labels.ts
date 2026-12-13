/** White labels under the 3D controls (Move, Player, Shoot) and the hint line: off unless turned on, kept on this device. */
const KEY = 'dodgy.labels';

export const labelsOn = () => localStorage.getItem(KEY) === '1';

export function setLabelsOn(on: boolean) {
  localStorage.setItem(KEY, on ? '1' : '0');
  applyLabels();
}

/** Shows or hides them (styles.css reads html[data-labels]). */
export function applyLabels() {
  if (typeof document !== 'undefined') document.documentElement.dataset.labels = labelsOn() ? 'on' : 'off';
}
