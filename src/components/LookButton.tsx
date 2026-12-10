import { useState } from 'react';
import type { ViewStyle } from '../lib/types';
import { LOOKS, nextLook } from '../lib/look';

const ICON: Record<ViewStyle, string> = { standard: '◎', cozy: '☀', real: '◆' };

/** Small button that switches the view style (Standard, Cozy, Hyper-real). Visual only. */
export default function LookButton({ value, onChange }: { value?: ViewStyle; onChange: (v: ViewStyle) => void }) {
  const [tip, setTip] = useState('');
  const cur = LOOKS.find((l) => l.id === (value ?? 'standard')) ?? LOOKS[0];
  return (
    <span className="look-wrap">
      <button
        className="btn look-btn"
        aria-label={'View style: ' + cur.name + '. Tap to switch.'}
        onClick={() => {
          const n = nextLook(value);
          onChange(n);
          const l = LOOKS.find((x) => x.id === n)!;
          setTip(l.name + ' style');
          window.setTimeout(() => setTip(''), 1600);
        }}
      >
        <span className="look-icon">{ICON[cur.id]}</span>
        <span className="look-name">{cur.name}</span>
      </button>
      {tip && <span className="look-tip">{tip}</span>}
    </span>
  );
}
