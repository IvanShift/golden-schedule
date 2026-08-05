# Wider Desktop Character Design

## Goal

Make Zhongli occupy nearly all of the free area to the right of the authenticated desktop schedule, without overlapping the schedule, distorting the image, or changing the login and mobile layouts.

## Current behavior and root cause

The authenticated character uses the same workspace scale as the schedule, but its reference box is fixed at `330px` wide and offset `120px` from the reference workspace's right edge. At a `1366x768` viewport, the shared scale is `768 / 1080`, so the character is only about `235px` wide inside a free area of roughly `360px`.

The source image is `865x1819` and already has a suitable portrait aspect ratio. The image itself does not need modification.

## Design

For authenticated desktop layouts wider than `900px`:

- Set `.workspace-character` to a `430px` reference width.
- Set its right offset to `16px` within the `1920x1080` reference workspace.
- Keep the existing `1052px` reference height and bottom anchor at `0`.
- Keep `object-fit: contain`, so the image remains proportional and fully visible.
- Continue scaling the character canvas with the same `--workspace-scale` value used by the schedule.

At `1366x768`, this produces a displayed character width of about `306px`, filling approximately 85–90% of the visible free area while retaining a small right margin.

## Preserved behavior

- The character does not intercept pointer events.
- The character remains anchored to the viewport bottom.
- The schedule geometry and workspace scale calculation do not change.
- The unauthenticated login character keeps its existing selectors and dimensions.
- At `900px` and below, the existing mobile reset continues to control character sizing and placement.

## Verification

- Extend the stylesheet contract test to assert the desktop character width is `430px` and its right offset is `16px`.
- Run the focused `WorkspaceFrame` test first.
- Run the full Vitest suite and production build.
- Manual visual verification remains the user's step, with `1366x768` as the primary viewport from the reported screenshot.
