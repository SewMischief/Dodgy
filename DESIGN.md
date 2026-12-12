# DESIGN.md: dodgy

Plain-text design guide for the dodgy app (paintball coaching PWA for the Seattle Uprising).
Read this before changing any screen, so new work matches what is already there.
Format follows the [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) sections.
The code is the source of truth: themes in `src/lib/look.ts`, CSS tokens in `src/styles.css`.

## 1. Feel

- A small personal coaching tool for one team, not a product. Calm, grown up, and fast.
- Planning and scouting are ~90% of team use, so they come first. Build/prep is mostly one person and stays tucked away.
- Speed matters more than looks. Lean screens, few taps, nothing that animates for show.
- **No nudges or engagement prompts**: no badges, streaks, "try this!" popups, or reminders to use the app.
- Free only: no paid APIs, keys, credits, or services.

## 2. Themes and color tokens

Five themes. **Clear is first in every theme list.** A theme changes only how things look (colors, light,
sky, grass, scenery, buttons). **Bunker shapes, sizes, and places are the same in every theme.**

| Token | Clear | Standard | Linen | Lodge | Blaze |
|---|---|---|---|---|---|
| Tone | light | dark | light | dark | dark |
| `--bg` | `#f1eee8` | `#0b1d2a` | `#f4efe6` | `#1b1915` | `#161616` |
| `--panel` | `#fcfaf6` | `#12293a` | `#fbf8f2` | `#23201b` | `#1f1e1d` |
| `--panel-2` | `#f4f1eb` | `#1a3549` | `#f1ebe0` | `#2c2822` | `#2a2826` |
| `--line` | `#e3ddd2` | `#2a4a62` | `#e2d9c9` | `#3d372d` | `#3b3734` |
| `--text` | `#1c1917` | `#eef4f8` | `#3b322b` | `#ece4d4` | `#efe7de` |
| `--muted` | `#615a52` | `#9db3c4` | `#857868` | `#a99e88` | `#a99d91` |
| `--accent` | `#1d4ed8` | `#f2552c` | `#b5654a` | `#b8925a` | `#c8672f` |
| `--accent-2` | `#1d4ed8` | `#3fb0ff` | `#7d9277` | `#7f9a74` | `#d58a5a` |
| `--danger` | `#c62828` | `#e5484d` | `#b5524a` | `#b5524a` | `#d9534a` |
| `--radius` | 10px | 12px | 10px | 8px | 10px |
| Bunker body / cap | `#c8102e` / `#1f5fbf` | `#d71f26` / `#1f6fd1` | `#b5654a` / `#5d7489` | `#9a5b3e` / `#3f5a49` | `#c8672f` / `#2a2a2a` |
| 2D field | `#e1e7d9` (light) | `#2f7d3c` | `#7f9a68` | `#46633c` | `#3e6b44` |

Theme notes:
- **Clear**: made to be easy to read. Warm off-white, one blue, light field so lanes and players stand out, tabular numbers.
- **Standard**: the everyday NXL look. Navy panels, red bunkers.
- **Linen**: linen, terracotta, and sage. Flat buttons, serif headings, one-color 2D bunkers, meadow scenery.
- **Lodge**: walnut, leather, and brass. Brass left edge on list rows, serif headings, forest scenery. No wood grain.
- **Blaze**: muted blaze orange and matte black. Orange 2px top-bar underline, uppercase spaced brand text, matte bunkers.

Rules:
- Use the CSS variables (`var(--accent)` etc.), never hard-code a theme color in a component.
- A new color must work in all five themes. Check light (Clear, Linen) and dark (Standard, Lodge, Blaze).
- Old theme ids map to new ones in `src/lib/renames.ts` (Cozy → Linen, Woodsy → Lodge).

## 3. Type

- Body: system sans (`-apple-system, 'SF Pro Text', system-ui`), 16px. Linen and Lodge use `'Avenir Next'`.
- Headings: system sans; Linen and Lodge use a serif (`'Iowan Old Style', Palatino, Georgia`), weight 600.
- Buttons are weight 600. Small text is 13px, labels 12–14px. Never below 12px.
- Wording: say **"layout"**, never "map". Plain words, no jargon.

## 4. Components

- **Buttons** (`.btn`): min height 52px (44px in tight phone bars), radius `--radius`, weight 600.
  Variants: `primary` (accent fill), `accent`, `danger`, `ghost`, `icon` (52px square), `seg.on` / `toggle.on` (accent-2).
  Press = move down 1–2px. No hover-only behavior (touch first).
- **Selected / on**: a **soft blue glow** everywhere (`--sel-glow`: `0 0 0 2px #5cb8ffd9, 0 0 14px 4px #3fa2ff66`). Clear uses a plain 2px `#1d4ed8` ring.
- **Inputs**: min height 52px, 17px text, `--input-bg`.
- **Panels over the 3D view**: plain see-through `--glass` fill, no live blur (blur redraws on every move and costs speed).
- **Floating menus**: cards you can drag anywhere; `–` folds one into a small chip.
- **Side bar** (`SideRail.tsx`): one fixed 84px column on the left of every page (iPad), a bottom bar with five main sections plus More on phones. Plain line icons with a word under each; the current one gets an accent-2 tint. Nothing animates.
- **Logo**: pixel-art mark in lighter purple `#b98af0` (`public/app-icon.svg`). Transparent background in the app (top of the side bar, 56px; tapping it opens Your profile). White background only for the home-screen icon.

### Play / 3D walk controls

- **Move stick**: lower left. Round, 170px, with a 68px knob. In themes other than Standard it uses the theme's accent-2 ring and accent knob. Plain knob, no pictures on it.
- **Shoot**: lower right. A red stick the **same size and style** as the move stick (`#d93a2b` knob, `#f07a6e` ring) with a crosshair. Holding Shoot and dragging aims the view.
- **Lean**: two thick curved pills hugging the top of the move stick, in the stick's colors. Lean bends the upper body at the waist only.
- **Active states**: sprint and shooting glow yellow `#ffd84a`; picked lean glows blue `#5cb8ff`.
- **Arrange mode**: everything you can move gets a bold, static, soft-fading **blue glow** (no hard ring, no animation). Buttons "↺ Reset to default" and "Set". Spots are saved per device.
- **Minimap**: 50% see-through, small square −/+ size button, on/off in the View panel.
- **Walk icon**: mirrored left and right shoe prints with a separate heel, blue `#5cb8ff` (`ShoePrints.tsx`).

## 5. Icons

- Modern and clean: simple line icons on a 24px grid, `stroke="currentColor"`, stroke width 2, round caps and joins.
- Draw icons as inline SVG, not emoji, so they follow the theme color.
- Play uses the solid gamepad (`PlayIcon.tsx`, style `solid`).
- When offering icon choices, show a plain sheet of options.

## 6. Layout and responsive

- **iPad and iPhone first.** That's all the team uses. Desktop just has to work.
- Touch targets ≥ 44px, usually 52px. Respect safe areas (`--safe-top`, `--safe-bottom`).
- iPad: side bar on the left, content to the right. Phone (`html.phone`): bottom bar, slimmer top bars, wrapping button rows, and the minimap moves top right when held sideways.
- Home is sparse: few things to click, planning and scouting up front.
- iPad Safari clips fixed pop-ups inside a scrolling box, so portal pop-ups to `body`.

## 7. Bunkers and the field

- **Bunkers must always be real-world-accurate shapes and sizes.** Shapes come from Goldy's STL collection (`scripts/stl-import.mjs`, `src/lib/shapes/`). Art style is surface only.
- NXL field: 150 × 120 ft, 10 ft grid.
- 2D bunkers show their given name only (type codes appear only in Build).
- Shooting lanes: 3D lob peaks at 8 ft, upright over the straight line; 2D is a thick arrow with a gentle bow.

## 8. Speed

- Keep it lean: load heavy parts (3D, big data) only when needed.
- If a change could slow things down, measure before and after.
- Remove unused code, styles, and settings. No leftovers or duplicates.

## 9. Do's and don'ts

- Do use theme variables, test all five themes, and check iPad and phone.
- Do reuse the soft blue glow for anything selected or movable.
- Don't add nudges, streaks, badges, or anything that pushes use.
- Don't add paid services or API keys.
- Don't change bunker geometry for style.
- Don't animate for decoration.

## 10. Agent prompt guide

"Build this in dodgy's style: theme variables from DESIGN.md, 52px touch targets, line icons in `currentColor`,
soft blue glow for selected things, works in Clear, Standard, Linen, Lodge, and Blaze, iPad and iPhone first,
no animations or nudges, and keep it fast."
