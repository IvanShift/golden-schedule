# Shift Desktop Character Right Design

## Goal

Move Zhongli `32px` to the right on the authenticated desktop workspace so he covers less of the expanded schedule. Preserve the current schedule size and position.

## Current coupling

`CHARACTER_RIGHT_INSET = 16` currently serves two different purposes:

1. `calculateDesktopWorkspaceLayout` subtracts it while calculating the schedule width.
2. `calculateZoomAwareWorkspaceLayout` publishes it as the fixed character frame's CSS `right` value.

Changing this shared constant directly would move Zhongli but would also change schedule width. The two responsibilities must therefore be separated.

## Approved geometry

Replace the shared constant with two explicit desktop constants:

```ts
export const CHARACTER_LAYOUT_RIGHT_INSET = 16;
export const CHARACTER_DISPLAY_RIGHT_INSET = -16;
```

The schedule calculation continues to subtract `CHARACTER_LAYOUT_RIGHT_INSET`, so every schedule width and scale remains unchanged:

```ts
scheduleWidth =
  viewportWidth
  - characterWidth
  - CHARACTER_LAYOUT_RIGHT_INSET
  - SCHEDULE_CHARACTER_GAP
  + characterTransparentLeftInset
  + characterScheduleUnderlay;
```

The fixed character layer uses the display inset:

```ts
characterRightInset = CHARACTER_DISPLAY_RIGHT_INSET / relativeZoom;
```

The old frame used `right: 16px`; the new frame uses `right: -16px`. The difference is a `32px` move to the right at normal browser zoom.

## Browser zoom

Keep the existing inverse zoom correction. At `125%` Ctrl zoom, publish `-12.8px` instead of `12.8px`; the browser's zoom turns the `25.6` CSS-pixel difference into the same perceived `32px` shift. The same relationship applies at other Ctrl zoom levels.

Schedule scale and schedule viewport width continue to respond to Ctrl zoom exactly as they do now. Character width and height remain visually stable.

## Layering and clipping

The character frame remains fixed, bottom-aligned, above the schedule with `z-index: 1`, and noninteractive with `pointer-events: none`.

With `right: -16px`, the rectangular image frame extends `16px` beyond the viewport. The existing workspace horizontal clipping hides that off-screen portion and does not create a horizontal page scrollbar.

No CSS production change is required; the existing `right: var(--workspace-character-right)` rule receives the new desktop value.

## Responsive scope

- The change affects only the authenticated desktop path that calls `calculateZoomAwareWorkspaceLayout`.
- `MOBILE_WORKSPACE_LAYOUT` continues to publish the `16px` layout inset. The mobile character frame remains static and uses `right: auto` in the existing `max-width: 900px` rule.
- The unauthenticated login portrait is outside `WorkspaceFrame` and remains unchanged.
- The schedule panel coordinates, width, scale, data, controls, and interaction remain unchanged.

## Testing

- Update pure layout tests to use `CHARACTER_LAYOUT_RIGHT_INSET` when calculating schedule geometry.
- Assert normal desktop `characterRightInset` is `-16`.
- Assert `125%` Ctrl zoom publishes `-12.8` while schedule width/scale and character dimensions remain unchanged.
- Update `WorkspaceFrame` CSS-variable expectations to `-16` and `-12.8`.
- Preserve the CSS contract for fixed positioning, `z-index: 1`, pointer passthrough, and mobile `right: auto` behavior.
- Run focused layout tests, the complete Vitest suite, the production build, and `git diff --check`.
- Keep the local site running at `http://127.0.0.1:5173/` for final user inspection.

## Out of scope

- Changing schedule width, scale, left inset, or character underlay.
- Resizing, cropping, editing, or replacing Zhongli.
- Changing the login portrait or mobile layout.
- Changing schedule content, data, authentication, controls, or modals.
