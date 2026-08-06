# Expanded Schedule Width Design

## Goal

Make the authenticated desktop schedule fill the user-marked area from the left side of the viewport to Zhongli, with approximately `16px` of visual breathing room at the outer edges. Keep Zhongli at the current size and position.

## Current geometry

The fixed `1920px` desktop canvas currently centers a `1680px` app shell. With the existing `330px` character placeholder and `22px` grid gap, the schedule panel occupies reference coordinates `120..1448`.

That leaves a large unused band on the left. The schedule also stops before an additional visually usable band at the left edge of the character artwork. Together these spaces produce the empty area highlighted by the user.

## Approved approach

Use the full marked desktop area and allow the schedule to extend slightly beneath the left edge of the character PNG. Zhongli remains in a separate fixed layer above the schedule. The image already has `pointer-events: none`, so the small overlap does not block schedule interaction.

The change applies only to the authenticated desktop workspace.

## Reference schedule panel

On authenticated desktop widths only, move the app shell from a centered `1680px` box to a `1784px` box with a `16px` reference left inset:

```css
@media (min-width: 901px) {
  .app-shell {
    width: min(1784px, calc(100% - 32px));
    margin: 0 auto 0 16px;
  }
}
```

The existing base rule and mobile overrides remain unchanged.

The existing desktop grid keeps its `330px` character placeholder and `22px` gap. Therefore the schedule panel occupies:

```text
left edge:   16
right edge:  16 + 1784 - 330 - 22 = 1448
```

The reference schedule right edge stays `1448`, so the established schedule scale contract does not need a new denominator. The panel becomes `1432px` wide instead of `1328px`, while its reference right edge remains stable.

The `16px` value is part of the scaled reference canvas. Around the user's current desktop size it renders as approximately `16px`; it scales with the schedule on other desktop viewport sizes and browser zoom levels.

## Schedule-to-character underlay

Keep the current character aspect ratio, `30%` viewport-width cap, vertical inset, right inset, and transparent-left measurement:

```ts
CHARACTER_TRANSPARENT_LEFT_RATIO = 494 / 2988;
```

Add one more band of the same proportional width as usable schedule underlay:

```ts
CHARACTER_SCHEDULE_UNDERLAY_RATIO = 494 / 2988;
characterScheduleUnderlay =
  characterWidth * CHARACTER_SCHEDULE_UNDERLAY_RATIO;
```

Calculate schedule width as:

```ts
scheduleWidth =
  viewportWidth
  - characterWidth
  - CHARACTER_RIGHT_INSET
  - SCHEDULE_CHARACTER_GAP
  + characterTransparentLeftInset
  + characterScheduleUnderlay;
```

This adds about `95px` of width at a normalized `1920px` desktop and about `102px` at `2048px`. Zhongli is still rendered above the schedule, so any nontransparent artwork at the lower left edge covers the schedule rather than being cropped or moved.

## Expected reference example

At `1920x1080`:

- character frame remains `576x888.289px`;
- schedule width becomes approximately `1514.458px`;
- schedule scale becomes approximately `1.045897`;
- the schedule panel renders from approximately `16.734px` to `1514.458px`;
- the rendered schedule panel is approximately `1497.724px` wide.

This matches the user-marked region while making the schedule controls, text, cards, and rows slightly larger. Zhongli's dimensions do not change.

## Responsive and zoom behavior

- Browser Ctrl zoom continues to scale the schedule through the existing normalized layout calculation.
- Zhongli keeps the existing inverse zoom correction and therefore retains a stable perceived size.
- Horizontal schedule scrolling remains available when the scaled schedule exceeds its viewport.
- The existing `max-width: 900px` mobile layout and `max-width: 760px` app-shell override remain unchanged.
- Login layout and portrait sizing remain unchanged.

## Testing

- Add a pure layout assertion for the extra proportional character underlay.
- Update expected schedule widths and scales at representative desktop sizes and Ctrl zoom levels.
- Add a CSS contract assertion for the `1784px` shell width and `16px` left inset.
- Preserve assertions for character dimensions, positioning, z-index behavior, pointer passthrough, mobile layout, and horizontal scrolling.
- Run the focused layout tests, complete Vitest suite, production build, and `git diff --check`.
- Leave the local site running at `http://127.0.0.1:5173/` for user visual inspection.

## Out of scope

- Resizing, moving, cropping, or editing Zhongli.
- Changing the PNG asset.
- Changing the schedule's data, controls, lesson behavior, authentication, or modal behavior.
- Changing the login or mobile presentation.
