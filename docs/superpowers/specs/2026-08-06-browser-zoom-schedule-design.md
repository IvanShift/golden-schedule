# Browser Zoom Schedule Scaling Design

## Goal

Make browser zoom through `Ctrl` + `+` / `Ctrl` + `-` visibly scale the authenticated desktop schedule while Zhongli keeps the same perceived size on screen. If an enlarged schedule no longer fits in the space to the left of Zhongli, that schedule area must scroll horizontally instead of overlapping the character.

Normal browser-window resizing at an unchanged zoom level must preserve the current adaptive behavior. Mobile and login layouts remain unchanged.

## Root cause

Browser zoom changes both the browser's page scale and the CSS viewport dimensions. The current layout recalculates the schedule scale from the smaller or larger CSS viewport, which approximately cancels the visual effect of browser zoom. Zhongli is affected by the browser's page scale as well, despite already having the intended size.

`window.devicePixelRatio` changes when the user changes browser zoom. Comparing it with the value captured when the application loads gives a relative zoom factor:

```ts
relativeZoom = currentDevicePixelRatio / initialDevicePixelRatio;
```

The initial value is the session baseline. This means the page also works when it is first opened at a zoom level other than 100%; subsequent `Ctrl` zoom changes are measured relative to that initial level.

## Zoom-aware geometry

Desktop mode remains strictly wider than `900px` in the current CSS viewport.

Before calling the existing desktop layout calculation, restore normalized viewport dimensions:

```ts
normalizedWidth = viewportWidth * relativeZoom;
normalizedHeight = viewportHeight * relativeZoom;
normalizedLayout = calculateDesktopWorkspaceLayout(
  normalizedWidth,
  normalizedHeight,
);
```

The schedule keeps `normalizedLayout.scheduleScale`. The browser's own page scale then makes the schedule visibly grow or shrink under `Ctrl` zoom rather than being cancelled by a responsive recalculation.

Zhongli's CSS dimensions and fixed positioning offsets are divided by `relativeZoom`:

```ts
characterWidth = normalizedLayout.characterWidth / relativeZoom;
characterHeight = normalizedLayout.characterHeight / relativeZoom;
characterRightInset = 16 / relativeZoom;
```

After the browser applies its page scale, Zhongli and the right inset retain the same perceived size.

The schedule receives a dedicated viewport width:

```ts
scheduleViewportWidth = normalizedLayout.scheduleWidth / relativeZoom;
```

The transformed schedule content keeps its normalized width. At zoom levels above the baseline, the content therefore becomes wider than its viewport and can be scrolled horizontally. At or below the baseline it continues to fit naturally.

Invalid, missing, zero, or non-finite pixel-ratio values fall back to `1`, so the current resizing behavior remains available even when zoom information cannot be used.

## Component contract

Extend viewport state in `WorkspaceFrame` to include `devicePixelRatio`. Capture the initial safe pixel ratio once per mount, and update the current width, height, and pixel ratio together on every `resize` event.

Keep the zoom arithmetic in a pure function so exact behavior is unit-testable. Its desktop result includes the existing schedule and character values plus:

```ts
type ZoomAwareWorkspaceLayout = DesktopWorkspaceLayout & {
  scheduleViewportWidth: number;
  characterRightInset: number;
  relativeZoom: number;
};
```

`WorkspaceFrame` publishes two additional CSS variables:

- `--workspace-viewport-width`
- `--workspace-character-right`

Existing schedule-scale, schedule-dimension, and character-dimension variables remain in use.

## CSS behavior

- `.workspace-size-reserver` uses `--workspace-viewport-width` and becomes the horizontal scroll container with `overflow-x: auto`.
- A new inner scroll-width layer uses `--workspace-scaled-width`, retains the scaled content height, and clips the transformed `1920px` canvas at the schedule's existing `1448px` reference right edge. This prevents the former empty character slot from creating a long blank scroll range.
- Its height continues to follow the scaled schedule content, avoiding an independent vertical schedule scrollbar.
- `.workspace-content-canvas` keeps the existing schedule transform and top-left transform origin.
- `.workspace-character-frame` uses `--workspace-character-right` while remaining fixed to the bottom of the viewport.
- The scroll container is restricted to the schedule region and cannot cover Zhongli.
- At `900px` and below, existing mobile styles reset the desktop sizing and overflow behavior.
- Login-specific markup and styling are unchanged.

## Expected behavior

Starting at the baseline zoom:

- changing only the browser-window width recalculates the schedule scale as it does now;
- changing browser zoom while the physical browser area is unchanged keeps the normalized layout and schedule scale stable;
- the browser's page scale visibly enlarges or reduces the schedule;
- Zhongli's inverse CSS sizing keeps the character's perceived dimensions stable;
- zooming in far enough introduces a horizontal scrollbar only for the schedule area.

Moving the browser between displays with different device pixel ratios can resemble a zoom change. A following resize event recalculates the layout using the new ratio relative to the session baseline; this is an accepted limitation of browser zoom detection.

## Testing

- Pure unit tests cover zoom normalization, character inverse sizing, schedule viewport width, and invalid pixel-ratio fallback.
- A component test starts at a baseline pixel ratio, simulates a proportional CSS-viewport and pixel-ratio change, and verifies that the schedule scale stays stable while Zhongli's CSS dimensions are inversely adjusted.
- A component test verifies that normal width resizing at an unchanged pixel ratio still changes the schedule scale.
- CSS contract tests verify the schedule-only horizontal scroll container, its viewport-width variable, the clipped inner scroll-width layer, and the zoom-corrected character right inset.
- Run the full Vitest suite, production build, and `git diff --check`.
- The user performs final visual verification with browser `Ctrl` zoom on the running local site.

## Out of scope

- Custom in-app zoom controls.
- Vertical schedule scaling independent of the existing desktop layout.
- Changes to mobile, login, lesson data, Supabase, schedule content, or image assets.
