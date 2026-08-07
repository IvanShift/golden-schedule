# Prevent Character and Schedule Overlap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the desktop schedule unchanged while positioning Zhongli so the first visible pixel of `ultimate.png` begins `4px` after the schedule's right edge at every desktop viewport and Ctrl-zoom level.

**Architecture:** Preserve `calculateDesktopWorkspaceLayout` as the sole owner of schedule geometry. Replace the fixed desktop display inset in `calculateZoomAwareWorkspaceLayout` with an inset derived from normalized viewport width, schedule width, character width, and the measured `323 / 2988` visible-left ratio; divide that result by relative zoom before publishing it to CSS.

**Tech Stack:** React 18, TypeScript, Vite, Vitest, happy-dom, CSS custom properties

## Global Constraints

- Keep schedule width, scale, left inset, content, controls, and interactions unchanged.
- Keep character width, height, bottom alignment, asset, shadow, `z-index`, and pointer behavior unchanged.
- Preserve a perceived `4px` gap between the schedule's right edge and the first visible pixel of `ultimate.png`.
- Use the measured `CHARACTER_VISIBLE_LEFT_RATIO = 323 / 2988` only for character collision positioning.
- Keep `CHARACTER_TRANSPARENT_LEFT_RATIO = 494 / 2988`, `CHARACTER_SCHEDULE_UNDERLAY_RATIO = 494 / 2988`, `CHARACTER_LAYOUT_RIGHT_INSET = 16`, and `SCHEDULE_CHARACTER_GAP = 4` in schedule layout.
- Preserve inverse Ctrl-zoom correction by dividing the normalized character right inset by `relativeZoom`.
- Preserve the mobile fallback and existing mobile `right: auto` behavior.
- Do not change production CSS, the image asset, login, authentication, schedule data, or controls.
- Keep the existing local site on `http://127.0.0.1:5173/` running during isolated verification.

---

### Task 1: Derive the desktop character position from the schedule boundary

**Files:**
- Modify: `src/workspaceScale.test.ts`
- Modify: `src/WorkspaceFrame.test.tsx`
- Modify: `src/workspaceScale.ts`

**Interfaces:**
- Consumes: `calculateDesktopWorkspaceLayout(width: number, height: number): DesktopWorkspaceLayout`
- Consumes: `SCHEDULE_CHARACTER_GAP = 4`
- Produces: `CHARACTER_VISIBLE_LEFT_RATIO = 323 / 2988`
- Produces: `calculateZoomAwareWorkspaceLayout(width, height, currentPixelRatio, initialPixelRatio)` whose `characterRightInset` places the first visible character pixel after the schedule edge
- Preserves: `ZoomAwareWorkspaceLayout` and all CSS custom-property names

- [ ] **Step 1: Add RED expectations for the measured image boundary and derived position**

In `src/workspaceScale.test.ts`, leave production imports unchanged for the RED run and add a test-only measured ratio near the imports:

```ts
const EXPECTED_CHARACTER_VISIBLE_LEFT_RATIO = 323 / 2988;
```

Update the `125%` zoom expectation:

```ts
expect(layout.characterRightInset).toBeCloseTo(-89.7542168674699, 6);

const firstVisibleCharacterPixel =
  1536
  - layout.characterWidth
  - layout.characterRightInset
  + layout.characterWidth * EXPECTED_CHARACTER_VISIBLE_LEFT_RATIO;

expect(firstVisibleCharacterPixel).toBeCloseTo(
  layout.scheduleViewportWidth + SCHEDULE_CHARACTER_GAP / layout.relativeZoom,
  6,
);
```

Update the unchanged-pixel-ratio expectation at `1600x1080`:

```ts
expect(layout.characterRightInset).toBeCloseTo(-90.8273092369477, 6);
```

Update every invalid pixel-ratio fallback expectation at `1920x1080`:

```ts
expect(layout.characterRightInset).toBeCloseTo(-112.192771084337, 6);
```

Replace the obsolete `moves only the character frame 32 pixels right at normal zoom` test with:

```ts
it('places the first visible character pixel four pixels after the schedule', () => {
  const viewportWidth = 1920;
  const layout = calculateZoomAwareWorkspaceLayout(viewportWidth, 1080, 1, 1);
  const firstVisibleCharacterPixel =
    viewportWidth
    - layout.characterWidth
    - layout.characterRightInset
    + layout.characterWidth * EXPECTED_CHARACTER_VISIBLE_LEFT_RATIO;

  expect(layout.scheduleWidth).toBeCloseTo(1514.457831, 6);
  expect(layout.scheduleScale).toBeCloseTo(1.045896292, 6);
  expect(layout.characterWidth).toBeCloseTo(576, 6);
  expect(layout.characterHeight).toBeCloseTo(888.289157, 6);
  expect(layout.characterRightInset).toBeCloseTo(-112.192771084337, 6);
  expect(firstVisibleCharacterPixel).toBeCloseTo(
    layout.scheduleViewportWidth + SCHEDULE_CHARACTER_GAP,
    6,
  );
});
```

In `src/WorkspaceFrame.test.tsx`, update the desktop CSS-variable expectations:

```ts
expect(
  Number(viewport?.style.getPropertyValue('--workspace-character-right').replace('px', '')),
).toBeCloseTo(-112.192771084337, 6);
```

and at `125%` zoom:

```ts
expect(
  Number(viewport?.style.getPropertyValue('--workspace-character-right').replace('px', '')),
).toBeCloseTo(-89.7542168674699, 6);
```

Strengthen the existing mobile test without changing mobile behavior:

```ts
expect(viewport?.style.getPropertyValue('--workspace-character-right')).toBe('16px');
```

- [ ] **Step 2: Run focused tests and verify the expected RED state**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: FAIL because production still publishes the fixed `-16` inset at normal zoom and `-12.8` at `125%`. Schedule-width, schedule-scale, character-dimension, and mobile assertions must remain green.

- [ ] **Step 3: Implement the normalized collision-boundary calculation**

In `src/workspaceScale.ts`, replace:

```ts
export const CHARACTER_DISPLAY_RIGHT_INSET = -16;
```

with:

```ts
export const CHARACTER_VISIBLE_LEFT_RATIO = 323 / 2988;
```

In `calculateZoomAwareWorkspaceLayout`, name the normalized viewport width and derive the character position:

```ts
const normalizedViewportWidth = width * relativeZoom;
const normalizedLayout = calculateDesktopWorkspaceLayout(
  normalizedViewportWidth,
  height * relativeZoom,
);
const normalizedCharacterVisibleLeftInset =
  normalizedLayout.characterWidth * CHARACTER_VISIBLE_LEFT_RATIO;
const normalizedCharacterRightInset =
  normalizedViewportWidth
  - normalizedLayout.characterWidth
  + normalizedCharacterVisibleLeftInset
  - normalizedLayout.scheduleWidth
  - SCHEDULE_CHARACTER_GAP;
```

Publish the derived value:

```ts
characterRightInset: normalizedCharacterRightInset / relativeZoom,
```

Do not change `calculateDesktopWorkspaceLayout`, `WorkspaceFrame.tsx`, or production CSS.

- [ ] **Step 4: Replace the test-only ratio with the production export**

In `src/workspaceScale.test.ts`, import:

```ts
CHARACTER_VISIBLE_LEFT_RATIO,
```

Delete `EXPECTED_CHARACTER_VISIBLE_LEFT_RATIO` and use `CHARACTER_VISIBLE_LEFT_RATIO` in both first-visible-pixel calculations. The exact right-inset assertions independently pin the measured `323 / 2988` behavior.

- [ ] **Step 5: Run the focused tests and verify GREEN**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: 2 files passed, 32 tests passed. The output must contain no warnings or errors.

- [ ] **Step 6: Run complete verification**

Run:

```powershell
npm.cmd test
npm.cmd run build
git diff --check
git status --short --branch
```

Expected:

- 11 test files and 79 tests pass;
- TypeScript and Vite production build succeeds;
- `git diff --check` prints no errors;
- only `src/workspaceScale.ts`, `src/workspaceScale.test.ts`, and `src/WorkspaceFrame.test.tsx` are modified.

- [ ] **Step 7: Review the diff against protected geometry**

Run:

```powershell
git diff -- src/workspaceScale.ts src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Confirm from the diff:

- `calculateDesktopWorkspaceLayout` is unchanged apart from surrounding context;
- `CHARACTER_DISPLAY_RIGHT_INSET` is removed;
- the new ratio is used only in display-position calculation;
- no CSS, asset, login, mobile layout, or schedule-content file changed.

- [ ] **Step 8: Commit the implementation**

```powershell
git add -- src/workspaceScale.ts src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
git commit -m "Prevent character schedule overlap"
```

### Task 2: Verify the isolated browser build and hand off for visual inspection

**Files:**
- Verify only: `src/workspaceScale.ts`
- Verify only: `src/workspaceScale.test.ts`
- Verify only: `src/WorkspaceFrame.test.tsx`

**Interfaces:**
- Consumes: committed Task 1 branch
- Produces: isolated preview at `http://127.0.0.1:5174/`
- Preserves: existing main-worktree preview at `http://127.0.0.1:5173/`

- [ ] **Step 1: Re-run final branch checks**

Run:

```powershell
npm.cmd test
npm.cmd run build
$featureBase = git merge-base HEAD main
git diff --check "$featureBase..HEAD"
git status --short --branch
```

Expected: 79 tests pass, production build succeeds, diff check is clean, and the feature worktree has no uncommitted files.

- [ ] **Step 2: Start the isolated feature preview**

From the feature worktree, run with its resolved absolute path as `-WorkingDirectory`:

```powershell
Start-Process -FilePath 'npm.cmd' -ArgumentList @(
  'run', 'dev', '--',
  '--host', '127.0.0.1',
  '--port', '5174',
  '--strictPort'
) -WorkingDirectory (Get-Location).Path -WindowStyle Hidden
```

Record the listener PID. Do not stop the existing listener on port `5173`.

- [ ] **Step 3: Verify both local endpoints and the source contract**

Run:

```powershell
(Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:5173/').StatusCode
(Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:5174/').StatusCode
rg -n "CHARACTER_VISIBLE_LEFT_RATIO|normalizedCharacterRightInset|CHARACTER_LAYOUT_RIGHT_INSET" src/workspaceScale.ts src/WorkspaceFrame.tsx
```

Expected:

- both endpoints return `200`;
- the feature source contains the measured visible-left ratio and derived inset;
- mobile fallback still consumes `CHARACTER_LAYOUT_RIGHT_INSET`;
- no fixed `CHARACTER_DISPLAY_RIGHT_INSET` remains.

- [ ] **Step 4: Audit final scope and report the preview**

Run:

```powershell
$featureBase = git merge-base HEAD main
git diff --name-only "$featureBase..HEAD"
```

Expected: exactly the three Task 1 files differ from the feature base. Report `http://127.0.0.1:5174/` for the user's visual judgment and keep the feature server running until integration or explicit cleanup.
