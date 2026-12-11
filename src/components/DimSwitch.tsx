/**
 * The big 2D / 3D switch. It sits in the same spot (bottom right) in the 2D field walk and in 3D,
 * so going back and forth is one tap in one place.
 */
export default function DimSwitch({ is3d, onChange }: { is3d: boolean; onChange: (to3d: boolean) => void }) {
  return (
    <div className="dim-switch" role="group" aria-label="2D or 3D">
      <button className={'dim-btn' + (!is3d ? ' on' : '')} onClick={() => is3d && onChange(false)} aria-pressed={!is3d}>
        2D
      </button>
      <button className={'dim-btn' + (is3d ? ' on' : '')} onClick={() => !is3d && onChange(true)} aria-pressed={is3d}>
        3D
      </button>
    </div>
  );
}
