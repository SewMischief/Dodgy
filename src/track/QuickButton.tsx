import type { ButtonHTMLAttributes } from 'react';

/**
 * A button that answers as the finger lifts, not on the browser's later click: iPads and iPhones drop that click
 * right after a quick drag, or while another finger is down.
 */
export default function QuickButton({ onTap, ...rest }: { onTap: () => void } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  return (
    <button
      {...rest}
      onPointerDown={(e) => e.currentTarget.setPointerCapture?.(e.pointerId)}
      onPointerUp={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        if (e.button === 0 && e.clientX > r.left - 8 && e.clientX < r.right + 8 && e.clientY > r.top - 8 && e.clientY < r.bottom + 8) onTap();
      }}
      // Only from a keyboard or a screen reader: a tap has already been answered.
      onClick={(e) => e.detail === 0 && onTap()}
    />
  );
}
