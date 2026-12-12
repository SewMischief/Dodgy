/**
 * "− Fit +" bar on every field (Clear layout, Dec 11): Fit shows the whole field again, centered;
 * − and + zoom around the middle of the screen. Plain buttons, nothing animates.
 */
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export default function FitBar({ onZoom, onFit, fitted }: { onZoom: (k: number) => void; onFit: () => void; fitted?: boolean }) {
  return (
    <div className="fit-bar" role="group" aria-label="Zoom">
      <button onClick={() => onZoom(1 / 1.3)} aria-label="Zoom out">
        <svg viewBox="0 0 24 24" {...P}><path d="M5 12h14" /></svg>
      </button>
      <button className={'fit-mid' + (fitted ? '' : ' off-fit')} onClick={onFit} aria-label="Fit the whole field">
        <svg viewBox="0 0 24 24" {...P}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
        Fit
      </button>
      <button onClick={() => onZoom(1.3)} aria-label="Zoom in">
        <svg viewBox="0 0 24 24" {...P}><path d="M12 5v14M5 12h14" /></svg>
      </button>
    </div>
  );
}
