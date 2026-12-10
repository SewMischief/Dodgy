# Dodgy

Coaching app for the Seattle Uprising. It is a progressive web app (PWA): open it in Safari and use
**Share → Add to Home Screen** so it launches like an app and works with no signal.

Live link (once GitHub Pages is on): https://sewmischief.github.io/Dodgy/

## What is in it so far (Feature 1)

- **2D layout editor**: NXL field (150 x 120 ft, 10 ft grid, start bases at each end). Drag bunkers from
  the tray, turn them with two fingers or the round handle, name them, draw soft-edged named zones.
  Snap and Mirror are on by default. Undo and redo. One layout per tournament, saved on the device.
- **3D fly-through**: double tap an empty spot on the 2D field (or press 3D) to stand there. Drag to look,
  use the Move stick to walk, slide the eye height line. Afternoon sun; shadows off by default.
- **Bunker library**: Goldy's names and sizes. Change a size once and every layout updates.
- **Share**: copy a layout code to paste on another device, or share the layout as a file.

## Tech (chosen for this build)

React + TypeScript with Vite, Konva for the 2D editor, Three.js for 3D, IndexedDB (idb-keyval) for
on-device storage, vite-plugin-pwa for offline use, and GitHub Pages for free hosting
(`.github/workflows/deploy.yml` publishes every change that lands on `main`).

## For developers

```
npm install
npm run dev
npm run build
```
