# Layouts with their own field size

For the 1v1 field in `src/lib/duelLayouts.ts` (Hormesis 2023, 80 by 40 ft). A proposal from AC; Dodgy decides. Read from the code on main at cd8a11ee. Nothing here is built.

## Keep the 150 by 120 ft frame
Give `Layout` an optional `size: { length, width }` (unset = 150 by 120), and put the small field in the middle of the frame.
The 50 stays at x = 75 and the middle at y = 60, so these need no change: `mirror.ts`, sides and names (`x < 75`), flips (`150 - x`), saved plans, lanes, scouting, and the camera centers.

Only the edges move. One helper: `edges(layout)` = `{ x0, x1, y0, y1 }`, which is 35, 115, 40, and 80 for Hormesis.

## Everywhere
- `types.ts`: the new `size`. Carry it through save, backup, Save to Files, sharing (`watch/field.ts`), and copies, so an old file or an old app just reads it as full size.

## Build and Plan (2D)
- `FieldCanvas.tsx`: field rectangle, grid, lines, start boxes, clips, and the fit to the screen.
- `Editor.tsx`, `edit.ts`: where a bunker can be dropped or snapped.
- `FieldThumb.tsx`, `homeView.ts`: small pictures of the field.
- `track/FieldView.tsx`, `startSpot.ts`, `BreakoutEditor.tsx`: lines, start boxes, and where a breakout begins.

## Walk (3D)
- `scene3d.ts`: turf lines and numbers, start boxes, nets, boards, poles, and throwing a bunker over the net. In a scratch copy, changing only the two sizes drew all of it right at 80 by 40.
- `View3D.tsx`: walking limits, the starting spot, bird's-eye height, and the small map.
- `banners.ts`, `outerGround.ts`, `fogGround.ts`: they follow the edges.

## Play (`src/play`)
- `kit.ts`: `GameField` and `toGame` pass the size on.
- `loadLayout`: start boxes sit at `FW - w/2` and `w/2`; the walkable grid blocks past 1 and 149, and 1 and 119; `homes` and the first reachable cell use 4 and 146.
- Typed-in 4, 146, 149, and 119: player spawn, the edge clamp at about line 306, bunker spots at about line 357, `onBox`, drills, lanes, and the plan editor.
- `start.ts`: the five start spots and `spotAt`. `back.ts`: what counts as a back bunker (x up to 20 or 36).
- Bots: how far each style runs (`STY.d0`) is made for 150 ft. Scale it, or they run past the 50.
- Nets, boards, and lines (`turf`, `D(...)`, `EDGE`), the camera limits (`OUT3`), and the small maps.
- Check: sprint off the break, paint hits what you aim at in 1st and 3rd person, nobody leaves the field, and every normal layout plays the same as before.

## Could wait
Scouting, stats, Heat, and voice places: nobody scouts a 1v1 field yet.

## Order
1. `size` and `edges`, with every normal layout unchanged. 2. Build, Plan, and Walk. 3. Play. 4. Add Hormesis 2023 to the lists, last, so nobody opens it on a full-size field.
