// Poses and eye heights, with no three.js, so 2D screens (the Shot card) can use them without loading 3D.

export type Pose = 'standing' | 'crouch' | 'kneeling' | 'prone';

/** Order the player steps through when you hold on them. */
export const POSE_CYCLE: Pose[] = ['standing', 'crouch', 'kneeling', 'prone'];
export const POSE_NAME: Record<Pose, string> = { standing: 'Stand', crouch: 'Crouch', kneeling: 'Kneel', prone: 'Prone' };

/** Eye height for a person of height h in each pose, in feet. */
export function eyeFor(h: number, pose: Pose): number {
  if (pose === 'crouch') return h * 0.75;
  if (pose === 'kneeling') return h * 0.6;
  if (pose === 'prone') return Math.max(0.6, h * 0.15);
  return h * 0.93;
}
