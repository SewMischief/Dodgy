/**
 * The 2D / 3D switch. Clear layout (Dec 11): a small two-part switch in the top bar of every field page,
 * in the same spot in 2D and 3D, so going back and forth is one tap in one place.
 */
export default function DimSwitch({ is3d, onChange }: { is3d: boolean; onChange: (to3d: boolean) => void }) {
  return (
    <div className="dim-seg" role="group" aria-label="2D or 3D">
      <button className={'dim-opt' + (!is3d ? ' on' : '')} onClick={() => is3d && onChange(false)} aria-pressed={!is3d}>
        2D
      </button>
      <button className={'dim-opt' + (is3d ? ' on' : '')} onClick={() => !is3d && onChange(true)} aria-pressed={is3d}>
        3D
      </button>
    </div>
  );
}
