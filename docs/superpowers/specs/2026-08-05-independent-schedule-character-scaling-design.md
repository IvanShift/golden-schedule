# Independent Schedule and Character Scaling Design

## Goal

Scale the authenticated desktop schedule continuously with the horizontal space left after reserving room for Zhongli, while Zhongli remains independently sized to nearly the full viewport height. Width-only browser resizing must change the schedule scale without changing the character size.

## Root cause

The current layout derives one value from `min(viewportWidth / 1920, viewportHeight / 1080)` and applies it to both `.workspace-content-canvas` and `.workspace-character-canvas`. This creates two unwanted effects:

- viewport height caps schedule growth, so making a wide window wider may not change the schedule;
- the character inherits the schedule transform, so their sizes cannot respond independently.

## Desktop geometry

Desktop mode remains strictly wider than `900px`.

Use these reference values:

- Schedule right edge in the existing `1920px` canvas: `1448px` (`120px` app-shell left margin plus the existing `1328px` schedule column).
- Character source aspect ratio: `865 / 1819`.
- Character vertical inset: `24px` total.
- Character maximum viewport-width share: `42%`.
- Character right inset: `16px`.
- Gap between the schedule right edge and the character: `16px`.

For a desktop viewport:

```ts
heightLimitedCharacterHeight = viewportHeight - 24;
heightLimitedCharacterWidth = heightLimitedCharacterHeight * (865 / 1819);
characterWidth = Math.min(heightLimitedCharacterWidth, viewportWidth * 0.42);
characterHeight = characterWidth / (865 / 1819);
scheduleAvailableWidth = viewportWidth - characterWidth - 16 - 16;
scheduleScale = scheduleAvailableWidth / 1448;
```

The width cap only affects unusually narrow or tall desktop viewports. At normal desktop ratios, the character remains `viewportHeight - 24px` tall.

The schedule scale has no upper cap and is not limited by viewport height. A wide, short window may therefore require vertical page scrolling, which is intended.

## Component contract

Replace the shared scale-only derivation with a pure desktop layout function that returns:

```ts
type DesktopWorkspaceLayout = {
  scheduleScale: number;
  scheduleWidth: number;
  scheduleHeight: number;
  characterWidth: number;
  characterHeight: number;
};
```

`WorkspaceFrame` publishes independent CSS variables:

- `--workspace-scale`
- `--workspace-scaled-width`
- `--workspace-scaled-height`
- `--workspace-content-height`
- `--workspace-character-width`
- `--workspace-character-height`

On a width-only resize, `--workspace-scale` and schedule dimensions change, while the two character variables remain unchanged.

## CSS structure

- `.workspace-content-canvas` keeps the schedule transform and `transform-origin: top left`.
- `.workspace-size-reserver` aligns to the viewport left instead of centering the obsolete full `1920px` workspace.
- `.workspace-character-frame` is fixed to `right: 16px; bottom: 0`, uses the independent character width and height variables, and retains `pointer-events: none`.
- `.workspace-character-canvas` and `.workspace-character` fill that frame at `100%` width and height with no scale transform.
- `.workspace-character img` keeps `object-fit: contain` and bottom alignment.
- At `900px` and below, the existing mobile reset remains authoritative and the schedule scale is `1`.
- Login markup and login-specific character rules remain unchanged.

## Expected examples

At `2048x1080`:

- character height: `1056px`;
- character width: approximately `502.38px`;
- schedule available width: approximately `1513.62px`;
- schedule scale: approximately `1.04532`.

At `1366x768`:

- character height: `744px`;
- character width: approximately `353.83px`;
- schedule available width: approximately `980.17px`;
- schedule scale: approximately `0.67691`.

## Testing

- Pure unit tests cover the two expected desktop layouts, invalid dimensions, and the `42%` width cap.
- A component resize test keeps viewport height constant, changes viewport width, and asserts that schedule scale changes while character width and height remain identical.
- CSS contract tests verify the fixed right/bottom character frame, absence of a character scale transform, and preservation of pointer-event and image-fit behavior.
- Run the complete Vitest suite, production build, and `git diff --check`.
- The user performs final visual verification in the running local site.

## Out of scope

- Changes to login, mobile layout, lesson data, Supabase, schedule content, or source images.
- Browser zoom compensation. The contract responds to CSS viewport dimensions and normal browser resize events.
