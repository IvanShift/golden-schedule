# Balanced Character and Visible Gap Design

## Goal

Reduce Zhongli's visual dominance on standard desktop monitors, restore more width to the schedule, and remove the apparent empty band between the schedule and the first visible character pixels. Preserve the supplied `ultimate.png` without cropping or modification.

## Root cause

The current desktop layout reserves the full rectangular width of `ultimate.png`. The source is wider than the previous portrait and contains a transparent strip on its left side.

An alpha-channel scan of the `2988×4608` source shows that the first pixel with nonzero alpha is at horizontal coordinate `494`. Therefore `494 / 2988`, approximately `16.53%`, of the image frame is fully transparent on the left. Although the configured schedule-to-frame gap is `4px`, the visible gap includes this transparent strip and is roughly `100px` on the user's monitor.

## Desktop geometry

Reduce the existing maximum character width from `42%` to `30%` of the normalized viewport width:

```ts
CHARACTER_MAX_VIEWPORT_WIDTH_RATIO = 0.30;
```

Keep the source aspect ratio `2988 / 4608`, the `24px` vertical inset, the `16px` right inset, and the desired visible schedule gap of `4px`.

Represent the transparent source composition explicitly:

```ts
CHARACTER_TRANSPARENT_LEFT_RATIO = 494 / 2988;
```

Calculate schedule width from the first visible character pixel instead of the character frame edge:

```ts
characterTransparentLeftInset = characterWidth * CHARACTER_TRANSPARENT_LEFT_RATIO;
scheduleWidth =
  viewportWidth
  - characterWidth
  - CHARACTER_RIGHT_INSET
  - SCHEDULE_CHARACTER_GAP
  + characterTransparentLeftInset;
```

The schedule may extend beneath the fully transparent portion of the fixed character frame. It stops `4px` before the first nontransparent source pixel, so visible schedule content and visible artwork do not overlap.

The character frame remains right-aligned, bottom-aligned, above the schedule by its existing z-index, and noninteractive through `pointer-events: none`.

## Expected examples

At `1920×1080`:

- character frame: `576×888.289px`;
- transparent left portion: approximately `95.229px`;
- schedule width: approximately `1419.229px`;
- schedule scale: approximately `0.98013`.

At `2048×1080`:

- character frame: `614.4×947.508px`;
- transparent left portion: approximately `101.578px`;
- schedule width: approximately `1515.178px`;
- schedule scale: approximately `1.04639`.

This restores the schedule to approximately its pre-`ultimate.png` scale on common 16:9 desktop widths while making the new portrait visibly smaller.

## Responsive and zoom behavior

- The `30%` cap applies to normalized desktop viewport width, so common 16:9 screens receive the intended balance.
- On sufficiently wide screens, the existing viewport-height constraint can still become the limiting dimension.
- Browser Ctrl-zoom normalization remains unchanged. Schedule content still responds visibly to browser zoom while Zhongli retains a stable perceived size.
- Horizontal schedule scrolling remains available when zoomed content exceeds the visible schedule region.
- Existing mobile breakpoints and login portrait sizing remain unchanged; the new `30%` cap affects only authenticated desktop workspace geometry.
- Modal portals, schedule content, lesson behavior, authentication, and image assets remain unchanged.

## Testing

- Update pure layout expectations for the `30%` cap and transparent-left compensation at representative desktop sizes.
- Add a pure assertion that schedule width ends exactly `4px` before the calculated first visible character pixel.
- Update component expectations for baseline layout, ordinary width resize, observed content height, and 125% Ctrl zoom.
- Preserve CSS contract tests proving the schedule scroll layer and character positioning remain unchanged.
- Run the complete Vitest suite, production build, and `git diff --check`.
- Keep the local site running for final user inspection at normal zoom and with Ctrl `+` / `-`.

## Out of scope

- Editing, cropping, recompressing, or replacing `ultimate.png`.
- Changing login or mobile image presentation.
- Changing the schedule canvas, controls, modal layout, data, or authentication.
