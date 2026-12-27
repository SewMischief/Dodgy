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

/** Your own viewing heights in feet, for the poses you've set (App settings › Controls). The rest follow your height. */
export type OwnEyes = Partial<Record<Pose, number>>;
export const EYE_LOW = 0.5;
export const EYE_HIGH = 7.5;

/** The height you look from in a pose: your own if you set one. */
export const myEye = (h: number, pose: Pose, own?: OwnEyes): number => own?.[pose] ?? eyeFor(h, pose);

/** Your own heights after one tap on + or −: whole inches, inside the limits. */
export function nudgeEye(h: number, pose: Pose, own: OwnEyes | undefined, inches: number): OwnEyes {
  const v = Math.round(myEye(h, pose, own) * 12 + inches) / 12;
  return { ...own, [pose]: Math.max(EYE_LOW, Math.min(EYE_HIGH, v)) };
}
