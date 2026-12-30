/** Home, Dallas, God, and alpha: the bunkers right by the start box, and the first ones up the middle. `x` is feet from the team's own end. */
export const isBack = (x: number, y: number, h: number) => h >= 4 && (x <= 20 || (x <= 36 && Math.abs(y - 60) < 25));
