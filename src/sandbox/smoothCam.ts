// Follow camera for Play (smooth style), built on camera-controls (yomotsu, MIT).
// Loaded only when Play starts in the smooth style. Our own touch handling stays in charge:
// camera-controls gets no screen to listen to, it only glides the camera toward where we ask.
import CameraControls from 'camera-controls';
import { Box3, Matrix4, Quaternion, Raycaster, Sphere, Spherical, Vector2, Vector3, Vector4, type PerspectiveCamera } from 'three';

CameraControls.install({ THREE: { Box3, Matrix4, Quaternion, Raycaster, Sphere, Spherical, Vector2, Vector3, Vector4 } });

export type SmoothCam = {
  /** Glide toward an eye spot (x, y, z) looking along (dx, dy, dz), tipped by roll (lean). Returns true while the camera is still moving. */
  follow: (x: number, y: number, z: number, dx: number, dy: number, dz: number, roll: number, smoothTime: number, snap: boolean, dt: number) => boolean;
  dispose: () => void;
};

export function makeSmoothCam(camera: PerspectiveCamera): SmoothCam {
  const cc = new CameraControls(camera);
  cc.minDistance = 0;
  cc.maxDistance = Infinity;
  // Never let it touch the zoom: ours is pinch zoom on the field of view.
  cc.dollyToCursor = false;
  const last = [NaN, NaN, NaN, NaN, NaN, NaN, NaN];
  let moving = true;
  return {
    follow(x, y, z, dx, dy, dz, roll, smoothTime, snap, dt) {
      const want = [x, y, z, dx, dy, dz, roll];
      const same = want.every((v, i) => v === last[i]);
      // Standing still with the camera settled: touch nothing, so the view isn't redrawn (saves battery).
      if (same && !moving && !snap) return false;
      if (!same || snap) {
        want.forEach((v, i) => (last[i] = v));
        cc.smoothTime = smoothTime;
        // The look spot sits 1 ft ahead, so the crosshair (screen center) still points exactly along the aim.
        void cc.setLookAt(x, y, z, x + dx, y + dy, z + dz, !snap);
      }
      moving = cc.update(dt);
      // camera-controls aims the camera fresh on every update, so the lean tilt goes on after it.
      if (roll) camera.rotateZ(roll);
      return moving;
    },
    dispose: () => cc.dispose(),
  };
}
