import { RELEASE } from '../lib/version';

/** The release number, small and white in the lower left corner, under the joystick (Goldy, Dec 20). */
export default function VersionTag() {
  return <span className="version-tag" aria-hidden="true">{RELEASE}</span>;
}
