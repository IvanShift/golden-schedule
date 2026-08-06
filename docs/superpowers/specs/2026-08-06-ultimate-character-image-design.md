# Ultimate Zhongli Image Design

## Goal

Replace the current Zhongli portrait with the user-provided transparent `src/assets/ultimate.png` everywhere it appears, while preserving the established responsive and browser-zoom behavior. Move the desktop character closer to the schedule without allowing overlap.

## Asset usage

- `App` imports `src/assets/ultimate.png` instead of `zhongli-teacher-clean.png`.
- The same imported asset remains shared by the login portrait and the authenticated `WorkspaceFrame` character.
- The source file is used as supplied. No cropping, recompression, recoloring, or additional background processing is in scope.
- Existing `object-fit: contain`, drop shadow, bottom alignment in the workspace, and login positioning remain unchanged.

## Desktop geometry

The new source dimensions are `2988×4608`, giving the exact aspect ratio:

```ts
CHARACTER_ASPECT_RATIO = 2988 / 4608;
```

The workspace layout uses this new ratio so the portrait continues to occupy nearly the full available viewport height instead of becoming shorter inside the former narrow frame.

Reduce the gap between the schedule edge and the character from `16px` to `4px`:

```ts
SCHEDULE_CHARACTER_GAP = 4;
```

The existing `16px` character right inset is unchanged. Schedule width continues to be the viewport width left after reserving the character, right inset, and gap. Browser Ctrl-zoom normalization and horizontal schedule scrolling remain unchanged.

## Responsive behavior

- On normal desktop aspect ratios, Zhongli remains height-limited and uses the new source aspect ratio.
- On narrow or tall desktop viewports, the existing `42%` viewport-width cap remains authoritative.
- Login, mobile breakpoints, and mobile image heights retain their current CSS behavior.
- No change is made to schedule content, controls, lesson data, modal portals, or authentication.

## Testing and verification

- Update pure layout expectations for the new aspect ratio and `4px` schedule gap.
- Add or update an integration assertion proving `ultimate.png` is the asset supplied to both the login portrait and `WorkspaceFrame`.
- Keep existing resize and Ctrl-zoom tests green with geometry derived from the new constants.
- Run the complete Vitest suite, production build, and `git diff --check`.
- Keep the local site running for the user's visual comparison.

## Success criteria

- `ultimate.png` appears everywhere Zhongli is rendered.
- The portrait is not distorted or cropped.
- The authenticated portrait remains nearly viewport-height and sits `4px` from the schedule region.
- Schedule resizing, Ctrl zoom, horizontal scrolling, login, mobile layout, and modals continue to work.
