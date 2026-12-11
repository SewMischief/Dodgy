/**
 * The 2D / 3D buttons (Goldy, Dec 11): a plain square for 2D and a cube for 3D.
 * The one you're on lights up in the theme's color with a big soft glow; the other stays quiet.
 * They sit in the same spot (bottom right) in the 2D field walk and in 3D, so going back and forth
 * is one tap in one place.
 */
const SQUARE = <rect x="10" y="10" width="44" height="44" rx="3" />;
const CUBE = (
  <>
    <path d="M32 6l22 12v28L32 58 10 46V18z" />
    <path d="M10 18l22 12 22-12M32 30v28" />
  </>
);

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg className="dim-icon" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export default function DimSwitch({ is3d, onChange }: { is3d: boolean; onChange: (to3d: boolean) => void }) {
  return (
    <div className="dim-switch" role="group" aria-label="2D or 3D">
      <button className={'dim-btn' + (!is3d ? ' on' : '')} onClick={() => is3d && onChange(false)} aria-pressed={!is3d} aria-label="2D">
        <Icon>{SQUARE}</Icon>
        <span>2D</span>
      </button>
      <button className={'dim-btn' + (is3d ? ' on' : '')} onClick={() => !is3d && onChange(true)} aria-pressed={is3d} aria-label="3D">
        <Icon>{CUBE}</Icon>
        <span>3D</span>
      </button>
    </div>
  );
}
