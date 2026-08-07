# Prevent Desktop Character and Schedule Overlap Design

## Goal

Keep the current desktop schedule width, scale, and position while moving Zhongli far enough right that no visible pixel of `ultimate.png` covers the Sunday column. Preserve a perceived `4px` gap between the schedule's right edge and the first visible character pixel.

## Root cause

The desktop layout currently uses `CHARACTER_TRANSPARENT_LEFT_RATIO = 494 / 2988` to reserve and extend schedule space beneath the character layer. That value is a layout band inherited from the earlier composition; it is not the actual alpha boundary of the current `ultimate.png`.

The current image is `2988x4608`. An alpha-bound scan found its first nontransparent pixel at horizontal coordinate `323`, so the visible silhouette begins at `323 / 2988` of the character frame. Positioning based on the older `494 / 2988` assumption lets hair and clothing overlap the schedule.

## Approved geometry

Keep the existing schedule calculation unchanged, including:

- `CHARACTER_TRANSPARENT_LEFT_RATIO = 494 / 2988`;
- `CHARACTER_SCHEDULE_UNDERLAY_RATIO = 494 / 2988`;
- `CHARACTER_LAYOUT_RIGHT_INSET = 16`;
- `SCHEDULE_CHARACTER_GAP = 4`.

Add a separate image-content boundary:

```ts
export const CHARACTER_VISIBLE_LEFT_RATIO = 323 / 2988;
```

For the normalized desktop viewport, calculate the character's right inset from the desired collision boundary instead of using a fixed `CHARACTER_DISPLAY_RIGHT_INSET`:

```ts
characterVisibleLeftInset =
  characterWidth * CHARACTER_VISIBLE_LEFT_RATIO;

characterRightInset =
  viewportWidth
  - characterWidth
  + characterVisibleLeftInset
  - scheduleWidth
  - SCHEDULE_CHARACTER_GAP;
```

This equation guarantees:

```ts
firstVisibleCharacterPixel === scheduleRightEdge + SCHEDULE_CHARACTER_GAP;
```

The fixed display inset constant is removed because the display position is now derived from the schedule edge, viewport, character size, and actual image boundary.

## Browser zoom

Continue calculating layout in normalized coordinates. Divide the derived normalized right inset by `relativeZoom` before publishing `--workspace-character-right`.

At `125%` Ctrl zoom, the CSS-coordinate gap is `4 / 1.25 = 3.2px`; browser zoom converts it back to the same perceived `4px` gap. Schedule scale and character dimensions retain their existing zoom behavior.

## Responsive and visual scope

- The change affects only the authenticated desktop path.
- Schedule width, scale, left inset, content, controls, and interactions remain unchanged.
- Character width, height, bottom alignment, asset, shadow, `z-index`, and pointer behavior remain unchanged.
- The mobile fallback continues to use `CHARACTER_LAYOUT_RIGHT_INSET`; existing mobile `right: auto` behavior remains unchanged.
- The unauthenticated login portrait remains unchanged.
- No production CSS or image edit is required.
- The character frame will extend farther beyond the right viewport edge. Existing clipping prevents a horizontal scrollbar.

## Testing

- Add a pure-layout assertion that the first visible character pixel equals the schedule right edge plus the normalized `4px` gap at normal desktop zoom.
- Add the equivalent assertion at `125%` Ctrl zoom, including inverse zoom correction.
- Preserve exact schedule width, scale, and character dimension expectations to prove they did not change.
- Update `WorkspaceFrame` CSS-variable expectations to the new derived right inset values.
- Preserve the mobile CSS contract and mobile fallback expectation.
- Run focused workspace tests, the complete Vitest suite, the production build, and `git diff --check`.
- Keep the local site at `http://127.0.0.1:5173/` available for the user's visual inspection.

## Out of scope

- Shrinking, moving, or otherwise changing the schedule.
- Resizing, cropping, editing, or replacing Zhongli.
- Moving the character behind the schedule.
- Changing login, mobile layout, schedule data, authentication, or controls.
