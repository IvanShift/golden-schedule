# Controlled dark-theme character overlap

## Context

The light and dark themes currently use the same character geometry. On desktop, the first meaningful character pixel is positioned 4 CSS pixels after the schedule, so neither illustration overlaps Sunday. The new dark artwork has a wide, decorative silhouette; keeping the entire figure strictly outside the schedule makes the composition feel excessively cropped or too small.

The approved reference keeps Zhongli large and lets only the left edge of the dark illustration—primarily the whip and flowing fabric—enter the schedule slightly.

## Scope

- Apply the overlap only to the dark theme on desktop widths above 900 pixels.
- Keep the dark character's width, height, right/bottom anchoring, and source asset unchanged.
- Keep schedule width and schedule scaling unchanged.
- Keep the light theme's existing 4-pixel separation unchanged.
- Keep the existing mobile layout at 900 pixels and below unchanged.

## Design

Add a theme-specific `scheduleOverlap` value to the character artwork configuration. The light artwork uses `0`; the dark artwork uses `60` CSS pixels.

Pass this value through `WorkspaceFrame` to the zoom-aware layout calculation. On desktop:

- when overlap is `0`, retain the current first-visible-pixel target of `schedule edge + 4 / relativeZoom`;
- when overlap is positive, target `schedule edge - scheduleOverlap` in viewport CSS pixels.

The positive overlap is converted into normalized workspace coordinates before calculating the character's right inset. This keeps the apparent overlap at 60 screen pixels while browser Ctrl `+` / `-` continues to scale the schedule and inversely correct the character dimensions.

Invalid overlap inputs—negative values, `NaN`, or infinities—fall back to `0`, preserving the non-overlapping default.

No CSS transform or asset-canvas modification is used. Positioning remains owned by the existing workspace geometry calculation, which already accounts for the illustration's meaningful alpha-left ratio.

## Testing

Add focused regressions proving that:

- dark desktop geometry places the first meaningful pixel exactly 60 CSS pixels inside the schedule at normal zoom;
- the same 60-pixel apparent overlap is preserved at 125% browser zoom;
- schedule dimensions and character dimensions are unchanged by enabling overlap;
- the light/default path retains its existing 4-pixel separation;
- invalid overlap values fall back to the light/default placement;
- `WorkspaceFrame` publishes the overlap-specific right inset without changing character dimensions;
- mobile layout and existing responsive CSS remain unchanged.

Run the focused workspace geometry/component tests, the full Vitest suite, the production build, and `git diff --check`.

## Acceptance criteria

- On the dark desktop theme, Zhongli remains at the current large size and overlaps the schedule by 60 CSS pixels, matching the approved visual direction.
- The overlap is limited to the artwork layer and does not change schedule width or Sunday content geometry.
- The light theme still begins 4 pixels after the schedule.
- Ctrl `+` / `-` changes schedule scale without changing the character's apparent size or the 60-pixel dark overlap.
- No mobile behavior, asset, palette, data, or publishing state changes.

## Non-goals

- Re-editing or resizing `ultimate-dark.png`.
- Changing the light-theme character placement.
- Shrinking the schedule or the character.
- Adding per-user overlap controls.
- Merging, pushing, or deploying the feature branch as part of this adjustment.
