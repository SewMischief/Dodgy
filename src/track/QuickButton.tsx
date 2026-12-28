import { type ButtonHTMLAttributes, useRef } from 'react';
import { HOLD } from './runs';

/**
 * A button that answers as the finger lifts, not on the browser's later click: iPads and iPhones drop that click
 * right after a quick drag, or while another finger is down.
 * That click is called off, so it can't land on a sheet the tap just opened. `onHold` answers a hold instead of a tap.
 */
export default function QuickButton({ onTap, onHold, ...rest }: { onTap: () => void; onHold?: () => void } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  const timer = useRef(0);
  const held = useRef(false);
  return (
    <button
      {...rest}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        held.current = false;
        window.clearTimeout(timer.current);
        if (onHold && e.button === 0)
          timer.current = window.setTimeout(() => {
            held.current = true;
            onHold();
          }, HOLD);
      }}
      onPointerUp={(e) => {
        window.clearTimeout(timer.current);
        if (held.current) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.button === 0 && e.clientX > r.left - 8 && e.clientX < r.right + 8 && e.clientY > r.top - 8 && e.clientY < r.bottom + 8) onTap();
      }}
      onPointerCancel={() => window.clearTimeout(timer.current)}
      onContextMenu={onHold && ((e) => e.preventDefault())}
      onTouchEnd={(e) => e.cancelable && e.preventDefault()}
      // Only from a keyboard or a screen reader: a tap has already been answered.
      onClick={(e) => e.detail === 0 && onTap()}
    />
  );
}
