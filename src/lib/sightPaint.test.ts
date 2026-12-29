import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paintSight, paintZone } from './sightPaint.ts';

/** A stand-in canvas that only writes down how each picture was laid on it. */
function canvas() {
  const laid: string[] = [];
  const x: Record<string, unknown> = { globalCompositeOperation: 'source-over', globalAlpha: 1, createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
  x.drawImage = () => laid.push(`${x.globalCompositeOperation} ${x.globalAlpha}`);
  for (const k of ['setTransform', 'clearRect', 'fillRect', 'putImageData', 'save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'clip', 'fill']) x[k] = () => {};
  return { width: 0, height: 0, laid, getContext: () => x };
}

test('Colors looks the same after Fog or Lit as it does from the start', () => {
  const had = globalThis.document;
  globalThis.document = { createElement: canvas } as unknown as Document;
  try {
    const opp = (id: string, y: number) => ({ id, x: 20, y, dir: 0, width: 120, pose: 'standing' as const, on: true, color: '#fff', eye: 5 });
    const opps = [opp('a', 20), opp('b', 100)];
    const c = canvas();
    const pic = c as unknown as HTMLCanvasElement;
    const colors = () => {
      c.laid.length = 0;
      paintSight({ color: pic }, opps, []);
      return [...c.laid];
    };
    const first = colors();
    assert.deepEqual(first, ['source-over 0.5', 'source-over 0.5', 'destination-over 0.5']);
    paintZone(pic, opps, [], 5);
    assert.deepEqual(colors(), first);
  } finally {
    globalThis.document = had;
  }
});
