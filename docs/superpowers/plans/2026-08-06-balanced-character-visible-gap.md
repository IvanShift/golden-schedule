# Balanced Character and Visible Gap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Limit authenticated desktop Zhongli to 30% of normalized viewport width and let the schedule use the fully transparent left portion of `ultimate.png`, leaving a true visible gap of `4px`.

**Architecture:** The pure workspace layout remains the single source of desktop geometry. It gains one source-composition constant for the transparent-left ratio, applies the smaller character width cap, and adds the scaled transparent inset back to schedule width. `WorkspaceFrame` and CSS require no production changes; only their numerical contract tests change.

**Tech Stack:** TypeScript, React 18, CSS transforms/custom properties, Vitest 3, happy-dom, Vite 6.

## Global Constraints

- Set `CHARACTER_MAX_VIEWPORT_WIDTH_RATIO` to exactly `0.30`.
- Add `CHARACTER_TRANSPARENT_LEFT_RATIO` as exactly `494 / 2988`.
- Keep `CHARACTER_ASPECT_RATIO = 2988 / 4608`.
- Keep `SCHEDULE_CHARACTER_GAP = 4`, `CHARACTER_RIGHT_INSET = 16`, `CHARACTER_VERTICAL_INSET = 24`, and `REFERENCE_SCHEDULE_RIGHT_EDGE = 1448`.
- Schedule width must end exactly `4px` before the first nontransparent character pixel: frame left plus `characterWidth * (494 / 2988)`.
- Preserve the supplied `ultimate.png` bytes, login sizing, mobile layout, Ctrl-zoom normalization, horizontal scrolling, character right/bottom alignment, CSS z-index/pointer behavior, modal portals, schedule content, data, and authentication.
- Do not modify `src/styles.css`, `src/WorkspaceFrame.tsx`, `src/App.tsx`, or image assets.
- Leave the local development server running for user verification.

---

### Task 1: Calculate layout from the visible character edge

**Files:**
- Modify: `src/workspaceScale.ts`
- Modify: `src/workspaceScale.test.ts`
- Modify: `src/WorkspaceFrame.test.tsx`

**Interfaces:**
- Produces: exported `CHARACTER_TRANSPARENT_LEFT_RATIO = 494 / 2988`.
- Changes: exported `CHARACTER_MAX_VIEWPORT_WIDTH_RATIO` from `0.42` to `0.30`.
- Preserves: `DesktopWorkspaceLayout`, `ZoomAwareWorkspaceLayout`, `calculateDesktopWorkspaceLayout(...)`, and `calculateZoomAwareWorkspaceLayout(...)` signatures.

- [ ] **Step 1: Add the visible-gap invariant test**

In `src/workspaceScale.test.ts`, import these existing/new constants:

```ts
import {
  CHARACTER_RIGHT_INSET,
  CHARACTER_TRANSPARENT_LEFT_RATIO,
  SCHEDULE_CHARACTER_GAP,
  calculateDesktopWorkspaceLayout,
  calculateZoomAwareWorkspaceLayout,
  isDesktopWorkspace,
} from './workspaceScale';
```

Add this test inside `independent desktop workspace layout`:

```ts
it('leaves four pixels between the schedule and first visible character pixel', () => {
  const viewportWidth = 1920;
  const layout = calculateDesktopWorkspaceLayout(viewportWidth, 1080);
  const characterFrameLeft = viewportWidth - layout.characterWidth - CHARACTER_RIGHT_INSET;
  const firstVisibleCharacterPixel =
    characterFrameLeft + layout.characterWidth * CHARACTER_TRANSPARENT_LEFT_RATIO;

  expect(firstVisibleCharacterPixel - layout.scheduleWidth).toBeCloseTo(
    SCHEDULE_CHARACTER_GAP,
    6,
  );
});
```

- [ ] **Step 2: Update pure geometry expectations**

Replace the existing desktop expectations in `src/workspaceScale.test.ts` with:

```ts
// calculateDesktopWorkspaceLayout(2048, 1080)
expect(layout.characterWidth).toBeCloseTo(614.4, 6);
expect(layout.characterHeight).toBeCloseTo(947.508434, 6);
expect(layout.scheduleWidth).toBeCloseTo(1515.17751, 6);
expect(layout.scheduleScale).toBeCloseTo(1.046393308, 6);
expect(layout.scheduleHeight).toBeCloseTo(1130.104773, 6);

// calculateDesktopWorkspaceLayout(1366, 768)
expect(layout.characterWidth).toBeCloseTo(409.8, 6);
expect(layout.characterHeight).toBeCloseTo(631.980723, 6);
expect(layout.scheduleWidth).toBeCloseTo(1003.951406, 6);
expect(layout.scheduleScale).toBeCloseTo(0.693336606, 6);
expect(layout.scheduleHeight).toBeCloseTo(748.803535, 6);

// calculateDesktopWorkspaceLayout(901, 1080), capped at 30 percent
expect(layout.characterWidth).toBeCloseTo(270.3, 6);
expect(layout.characterHeight).toBeCloseTo(416.848193, 6);
expect(layout.scheduleWidth).toBeCloseTo(655.388153, 6);
expect(layout.scheduleScale).toBeCloseTo(0.452616127, 6);
```

Rename the third test to `caps the character at 30 percent on a narrow tall desktop`.

Update `calculateZoomAwareWorkspaceLayout(1536, 864, 1.25, 1)` expectations:

```ts
expect(layout.relativeZoom).toBe(1.25);
expect(layout.scheduleScale).toBeCloseTo(0.980130467, 6);
expect(layout.scheduleWidth).toBeCloseTo(1419.228916, 6);
expect(layout.scheduleViewportWidth).toBeCloseTo(1135.383133, 6);
expect(layout.characterWidth).toBeCloseTo(460.8, 6);
expect(layout.characterHeight).toBeCloseTo(710.631325, 6);
expect(layout.characterRightInset).toBeCloseTo(12.8, 6);
```

Update the unchanged-DPR `1600×1080` scale expectation:

```ts
expect(layout.scheduleScale).toBeCloseTo(0.814473363, 6);
```

Keep fallback, breakpoint, viewport-equality, and invalid-pixel-ratio assertions unchanged.

- [ ] **Step 3: Update component geometry expectations**

In `src/WorkspaceFrame.test.tsx`, update the initial `1920×1080` assertions:

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-scale'))).toBeCloseTo(0.980130467, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-scaled-width').replace('px', ''))).toBeCloseTo(1419.228916, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-scaled-height').replace('px', ''))).toBeCloseTo(1058.540904, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-width').replace('px', ''))).toBeCloseTo(576, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-height').replace('px', ''))).toBeCloseTo(888.289157, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-viewport-width').replace('px', ''))).toBeCloseTo(1419.228916, 6);
```

Update the 125% Ctrl-zoom assertions:

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-viewport-width').replace('px', ''))).toBeCloseTo(1135.383133, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-width').replace('px', ''))).toBeCloseTo(460.8, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-height').replace('px', ''))).toBeCloseTo(710.631325, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-right').replace('px', ''))).toBeCloseTo(12.8, 6);
```

The `30%` width cap intentionally changes character size across common 16:9 widths. Preserve the width-only invariance test in the height-limited range by changing its initial viewport to `2560×1080`, its resized viewport to `2400×1080`, and its expected resized scale to:

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-scale'))).toBeCloseTo(1.248935313, 6);
```

The captured character width and height must remain equal across that resize.

Update the observed-content-height test at `1366×768`:

```ts
const scale = 0.6933366060928798;
expect(Number(viewport?.style.getPropertyValue('--workspace-content-height').replace('px', ''))).toBeCloseTo(1400 * scale, 6);
```

Keep the mobile, cleanup, DOM, and CSS contract assertions unchanged.

- [ ] **Step 4: Run the focused tests and verify RED**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: failures show the missing `CHARACTER_TRANSPARENT_LEFT_RATIO` export and old `42%`/full-frame schedule geometry. Existing unrelated assertions remain unaffected.

- [ ] **Step 5: Implement the minimal pure-layout change**

In `src/workspaceScale.ts`, change and add the constants:

```ts
export const CHARACTER_MAX_VIEWPORT_WIDTH_RATIO = 0.30;
export const CHARACTER_TRANSPARENT_LEFT_RATIO = 494 / 2988;
```

Inside `calculateDesktopWorkspaceLayout`, after calculating `characterHeight`, add:

```ts
const characterTransparentLeftInset =
  characterWidth * CHARACTER_TRANSPARENT_LEFT_RATIO;
```

Replace the schedule-width expression with:

```ts
const scheduleWidth = Math.max(
  1,
  width
    - characterWidth
    - CHARACTER_RIGHT_INSET
    - SCHEDULE_CHARACTER_GAP
    + characterTransparentLeftInset,
);
```

Do not change any type, function signature, zoom formula, fallback value, or other source file.

- [ ] **Step 6: Run focused tests and verify GREEN**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: both files pass, including the exact visible-gap invariant, height-limited resize, mobile mode, and Ctrl-zoom tests.

- [ ] **Step 7: Run complete verification**

Run:

```powershell
npm.cmd test
npm.cmd run build
git diff --check
git status --short
```

Expected: all Vitest files pass; TypeScript and Vite build succeed; whitespace validation is clean; only `src/workspaceScale.ts`, `src/workspaceScale.test.ts`, and `src/WorkspaceFrame.test.tsx` are changed.

- [ ] **Step 8: Commit the layout balance**

```powershell
git add -- src/workspaceScale.ts src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
git commit -m "Balance character and schedule spacing"
```

---

### Task 2: Final local handoff

**Files:**
- Verify only; no planned file changes.

**Interfaces:**
- Consumes: the committed Task 1 layout.
- Produces: a verified feature server for user visual inspection.

- [ ] **Step 1: Verify the committed state**

```powershell
npm.cmd test
npm.cmd run build
git diff --check HEAD^..HEAD
git status --short --branch
```

Expected: all tests and build pass, the implementation commit has no whitespace errors, and the worktree is clean.

- [ ] **Step 2: Serve and verify the feature worktree**

If the existing port `5173` server already serves this commit, verify it there. Otherwise, leave `5173` undisturbed and start the feature worktree on `127.0.0.1:5174` in a hidden background process.

Verify the chosen URL returns status `200` and that `/src/workspaceScale.ts` contains both:

```text
CHARACTER_MAX_VIEWPORT_WIDTH_RATIO = 0.30
CHARACTER_TRANSPARENT_LEFT_RATIO = 494 / 2988
```

Do not claim manual visual inspection.

- [ ] **Step 3: Hand off the visual comparison**

Ask the user to reload the verified feature URL and confirm that Zhongli is smaller, the schedule is restored to roughly its previous scale, the visible gap is approximately `4px`, and Ctrl `+` / `-` still behaves correctly.
