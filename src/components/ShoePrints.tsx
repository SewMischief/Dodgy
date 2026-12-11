/**
 * A left and a right shoe print (front of the sole plus a big separate heel) for the Walk buttons,
 * in place of the 👣 emoji (Goldy picked this design, "B4").
 */
// The left shoe: the big-toe side bulges and reaches higher, and the heel is a bit narrower than the front.
const SOLE = 'M13.5 1C18.5 1 21 5 21 10.5c0 5-1.6 9-3 12.5H7.5C6 20 4 16.5 4 12 4 5 8 1 13.5 1z';
const HEEL = 'M6.5 27.5h12c.5 2 .7 4.2.7 6.8 0 5.6-3 9.7-6.9 9.7S5.6 40 5.6 34.4c0-2.6.3-4.8.9-6.9z';

export default function ShoePrints({ size = '1.25em', color = '#5cb8ff' }: { size?: number | string; color?: string }) {
  return (
    <svg className="shoe-prints" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" style={{ verticalAlign: '-0.25em', flex: 'none' }}>
      <g fill={color}>
        {/* Left foot behind, right foot (mirrored) a step ahead. */}
        <g transform="translate(6 17) rotate(-6 12 22) scale(0.92)">
          <path d={SOLE} />
          <path d={HEEL} />
        </g>
        <g transform="translate(58 1) scale(-0.92 0.92) rotate(-6 12 22)">
          <path d={SOLE} />
          <path d={HEEL} />
        </g>
      </g>
    </svg>
  );
}
