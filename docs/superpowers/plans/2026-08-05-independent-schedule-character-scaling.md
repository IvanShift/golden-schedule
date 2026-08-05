# Independent Schedule and Character Scaling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scale the authenticated desktop schedule continuously into the horizontal space left by an independently viewport-sized Zhongli character.

**Architecture:** A pure layout function converts viewport dimensions into a schedule scale/reserved size and independent character dimensions. `WorkspaceFrame` publishes both sets as CSS variables; CSS transforms only the schedule canvas and anchors the untransformed character frame to the viewport's lower-right corner.

**Tech Stack:** React 18, TypeScript, CSS custom properties/transforms, Vitest 3, happy-dom, Vite 6.

## Global Constraints

- Desktop mode remains strictly wider than `900px`; `900px` and below retain the existing mobile layout and schedule scale `1`.
- The schedule reference right edge is exactly `1448px` inside the existing `1920px` canvas.
- The character source aspect ratio is exactly `865 / 1819`.
- The character has a total vertical inset of `24px`, a maximum width of `42%` of the viewport, a `16px` right inset, and a `16px` schedule gap.
- Schedule scale is based on remaining horizontal width and has no upper cap or viewport-height cap.
- Width-only resize changes schedule scale while preserving character width and height.
- Preserve `object-fit: contain`, bottom image alignment, `pointer-events: none`, login layout, mobile layout, schedule content, lesson logic, Supabase behavior, and source images.
- Browser zoom compensation is out of scope; the implementation responds to CSS viewport dimensions and resize events.
- Manual visual verification remains the user's final step and does not block the implementation commit.

---

### Task 1: Pure independent desktop layout contract

**Files:**
- Modify: `src/workspaceScale.ts`
- Modify: `src/workspaceScale.test.ts`

**Interfaces:**
- Produces: `REFERENCE_SCHEDULE_RIGHT_EDGE`, `CHARACTER_ASPECT_RATIO`, `CHARACTER_VERTICAL_INSET`, `CHARACTER_MAX_VIEWPORT_WIDTH_RATIO`, `CHARACTER_RIGHT_INSET`, and `SCHEDULE_CHARACTER_GAP` constants.
- Produces: `DesktopWorkspaceLayout` type.
- Produces: `calculateDesktopWorkspaceLayout(width: number, height: number): DesktopWorkspaceLayout`.
- Temporarily preserves: `calculateWorkspaceScale(width, height)` until Task 2 migrates its only consumer.

- [ ] **Step 1: Add failing unit tests for independent geometry**

Append this suite to `src/workspaceScale.test.ts` and add `calculateDesktopWorkspaceLayout` to its import:

```ts
describe('independent desktop workspace layout', () => {
  it('fills the width left by a viewport-height character at 2048x1080', () => {
    const layout = calculateDesktopWorkspaceLayout(2048, 1080);

    expect(layout.characterWidth).toBeCloseTo(502.166025, 6);
    expect(layout.characterHeight).toBeCloseTo(1056, 6);
    expect(layout.scheduleWidth).toBeCloseTo(1513.833975, 6);
    expect(layout.scheduleScale).toBeCloseTo(1.045465452, 6);
    expect(layout.scheduleHeight).toBeCloseTo(1129.102688, 6);
  });

  it('fills the width left by a viewport-height character at 1366x768', () => {
    const layout = calculateDesktopWorkspaceLayout(1366, 768);

    expect(layout.characterWidth).toBeCloseTo(353.798791, 6);
    expect(layout.characterHeight).toBeCloseTo(744, 6);
    expect(layout.scheduleWidth).toBeCloseTo(980.201209, 6);
    expect(layout.scheduleScale).toBeCloseTo(0.676934537, 6);
    expect(layout.scheduleHeight).toBeCloseTo(731.0893, 6);
  });

  it('caps the character at 42 percent on a narrow tall desktop', () => {
    const layout = calculateDesktopWorkspaceLayout(901, 1080);

    expect(layout.characterWidth).toBeCloseTo(378.42, 6);
    expect(layout.characterHeight).toBeCloseTo(795.775699, 6);
    expect(layout.scheduleWidth).toBeCloseTo(490.58, 6);
    expect(layout.scheduleScale).toBeCloseTo(0.338798343, 6);
  });

  it.each([
    [0, 1080],
    [-1, 1080],
    [Number.NaN, 1080],
    [Number.POSITIVE_INFINITY, 1080],
    [1920, 0],
    [1920, -1],
    [1920, Number.NaN],
    [1920, Number.POSITIVE_INFINITY],
  ])('returns a safe fallback for invalid viewport %sx%s', (width, height) => {
    expect(calculateDesktopWorkspaceLayout(width, height)).toEqual({
      scheduleScale: 1,
      scheduleWidth: 1448,
      scheduleHeight: 1080,
      characterWidth: 0,
      characterHeight: 0,
    });
  });
});
```

- [ ] **Step 2: Run the unit test and verify RED**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts
```

Expected: FAIL because `calculateDesktopWorkspaceLayout` is not exported.

- [ ] **Step 3: Implement the pure layout function**

Add to `src/workspaceScale.ts` without changing the existing desktop breakpoint or legacy scale function:

```ts
export const REFERENCE_SCHEDULE_RIGHT_EDGE = 1448;
export const CHARACTER_ASPECT_RATIO = 865 / 1819;
export const CHARACTER_VERTICAL_INSET = 24;
export const CHARACTER_MAX_VIEWPORT_WIDTH_RATIO = 0.42;
export const CHARACTER_RIGHT_INSET = 16;
export const SCHEDULE_CHARACTER_GAP = 16;

export type DesktopWorkspaceLayout = {
  scheduleScale: number;
  scheduleWidth: number;
  scheduleHeight: number;
  characterWidth: number;
  characterHeight: number;
};

const FALLBACK_DESKTOP_LAYOUT: DesktopWorkspaceLayout = {
  scheduleScale: 1,
  scheduleWidth: REFERENCE_SCHEDULE_RIGHT_EDGE,
  scheduleHeight: REFERENCE_WORKSPACE_HEIGHT,
  characterWidth: 0,
  characterHeight: 0,
};

export function calculateDesktopWorkspaceLayout(
  width: number,
  height: number,
): DesktopWorkspaceLayout {
  if (!isPositiveFinite(width) || !isPositiveFinite(height)) {
    return FALLBACK_DESKTOP_LAYOUT;
  }

  const heightLimitedCharacterHeight = Math.max(0, height - CHARACTER_VERTICAL_INSET);
  const heightLimitedCharacterWidth = heightLimitedCharacterHeight * CHARACTER_ASPECT_RATIO;
  const characterWidth = Math.min(
    heightLimitedCharacterWidth,
    width * CHARACTER_MAX_VIEWPORT_WIDTH_RATIO,
  );
  const characterHeight = characterWidth / CHARACTER_ASPECT_RATIO;
  const scheduleWidth = Math.max(
    1,
    width - characterWidth - CHARACTER_RIGHT_INSET - SCHEDULE_CHARACTER_GAP,
  );
  const scheduleScale = scheduleWidth / REFERENCE_SCHEDULE_RIGHT_EDGE;

  return {
    scheduleScale,
    scheduleWidth,
    scheduleHeight: REFERENCE_WORKSPACE_HEIGHT * scheduleScale,
    characterWidth,
    characterHeight,
  };
}
```

- [ ] **Step 4: Run the focused unit test and verify GREEN**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts
```

Expected: PASS, 25 cases.

- [ ] **Step 5: Commit the pure contract**

```powershell
git add src/workspaceScale.ts src/workspaceScale.test.ts
git commit -m "Calculate independent workspace layout"
```

---

### Task 2: Publish independent schedule and character variables

**Files:**
- Modify: `src/WorkspaceFrame.tsx`
- Modify: `src/WorkspaceFrame.test.tsx`
- Modify: `src/workspaceScale.ts`
- Modify: `src/workspaceScale.test.ts`

**Interfaces:**
- Consumes: `calculateDesktopWorkspaceLayout`, `DesktopWorkspaceLayout`, `REFERENCE_WORKSPACE_WIDTH`, and `REFERENCE_WORKSPACE_HEIGHT` from Task 1.
- Produces CSS variables: `--workspace-scale`, `--workspace-scaled-width`, `--workspace-scaled-height`, `--workspace-content-height`, `--workspace-character-width`, and `--workspace-character-height`.
- Removes: the obsolete `calculateWorkspaceScale` export and its old height-capped unit tests after the component migrates.

- [ ] **Step 1: Replace the old component scale expectations with independent-layout expectations**

In `src/WorkspaceFrame.test.tsx`, replace `publishes the 1920x1080 desktop scale and scaled dimensions` with:

```tsx
it('publishes independent schedule and character dimensions', async () => {
  setViewport(1920, 1080);
  await renderFrame();

  const viewport = container.querySelector<HTMLElement>('.workspace-viewport');
  expect(viewport?.dataset.workspaceMode).toBe('desktop');
  expect(Number(viewport?.style.getPropertyValue('--workspace-scale'))).toBeCloseTo(0.957067662, 6);
  expect(Number(viewport?.style.getPropertyValue('--workspace-scaled-width').replace('px', ''))).toBeCloseTo(1385.833975, 6);
  expect(Number(viewport?.style.getPropertyValue('--workspace-scaled-height').replace('px', ''))).toBeCloseTo(1033.633075, 6);
  expect(Number(viewport?.style.getPropertyValue('--workspace-character-width').replace('px', ''))).toBeCloseTo(502.166025, 6);
  expect(Number(viewport?.style.getPropertyValue('--workspace-character-height').replace('px', ''))).toBeCloseTo(1056, 6);
});
```

Replace `updates the shared scale after resize` with:

```tsx
it('changes only the schedule scale on a width-only resize', async () => {
  setViewport(1920, 1080);
  await renderFrame();
  const viewport = container.querySelector<HTMLElement>('.workspace-viewport');
  const initialCharacterWidth = viewport?.style.getPropertyValue('--workspace-character-width');
  const initialCharacterHeight = viewport?.style.getPropertyValue('--workspace-character-height');

  setViewport(1600, 1080);
  await act(async () => window.dispatchEvent(new Event('resize')));

  expect(Number(viewport?.style.getPropertyValue('--workspace-scale'))).toBeCloseTo(0.736073187, 6);
  expect(viewport?.style.getPropertyValue('--workspace-character-width')).toBe(initialCharacterWidth);
  expect(viewport?.style.getPropertyValue('--workspace-character-height')).toBe(initialCharacterHeight);
});
```

Update `scales observed content height beyond the reference minimum` to expect the new schedule scale:

```ts
const scale = 0.6769345369169509;
expect(Number(viewport?.style.getPropertyValue('--workspace-content-height').replace('px', ''))).toBeCloseTo(1400 * scale, 6);
```

- [ ] **Step 2: Run the component test and verify RED**

Run:

```powershell
npm.cmd test -- src/WorkspaceFrame.test.tsx
```

Expected: FAIL because the component still publishes the shared height-capped scale and has no character dimension variables.

- [ ] **Step 3: Migrate `WorkspaceFrame` to the independent layout**

In `src/WorkspaceFrame.tsx`, import `calculateDesktopWorkspaceLayout` and `type DesktopWorkspaceLayout` instead of `calculateWorkspaceScale`. Extend `WorkspaceStyle` with the two character variables.

Add this mobile layout constant outside the component:

```ts
const MOBILE_WORKSPACE_LAYOUT: DesktopWorkspaceLayout = {
  scheduleScale: 1,
  scheduleWidth: REFERENCE_WORKSPACE_WIDTH,
  scheduleHeight: REFERENCE_WORKSPACE_HEIGHT,
  characterWidth: 0,
  characterHeight: 0,
};
```

Replace the shared derivation with:

```ts
const desktop = isDesktopWorkspace(viewport.width);
const layout = desktop
  ? calculateDesktopWorkspaceLayout(viewport.width, viewport.height)
  : MOBILE_WORKSPACE_LAYOUT;
const scaledContentHeight = logicalContentHeight * layout.scheduleScale;
const workspaceStyle: WorkspaceStyle = {
  '--workspace-scale': `${layout.scheduleScale}`,
  '--workspace-scaled-width': `${layout.scheduleWidth}px`,
  '--workspace-scaled-height': `${layout.scheduleHeight}px`,
  '--workspace-content-height': `${scaledContentHeight}px`,
  '--workspace-character-width': `${layout.characterWidth}px`,
  '--workspace-character-height': `${layout.characterHeight}px`,
};
```

Do not change the existing resize listener, `ResizeObserver`, DOM hooks, or mobile mode selection.

- [ ] **Step 4: Remove the obsolete shared scale contract**

After `WorkspaceFrame` no longer imports it, delete `calculateWorkspaceScale` from `src/workspaceScale.ts`. In `src/workspaceScale.test.ts`, remove `calculateWorkspaceScale` from the import and delete the old `scales %sx%s uniformly`, invalid-width, and invalid-height tests. Keep the desktop breakpoint test and all Task 1 independent-layout tests.

- [ ] **Step 5: Run focused component and layout tests**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: PASS, 2 files and 18 tests.

- [ ] **Step 6: Commit the component migration**

```powershell
git add src/WorkspaceFrame.tsx src/WorkspaceFrame.test.tsx src/workspaceScale.ts src/workspaceScale.test.ts
git commit -m "Decouple schedule and character dimensions"
```

---

### Task 3: Transform only the schedule canvas

**Files:**
- Modify: `src/styles.css`
- Modify: `src/WorkspaceFrame.test.tsx`

**Interfaces:**
- Consumes: the six CSS variables published by Task 2.
- Preserves: current DOM hooks, mobile reset, login selectors, schedule content, and character image fit.
- Produces: an untransformed fixed character frame at the viewport lower-right corner.

- [ ] **Step 1: Write failing stylesheet contract assertions**

Replace the current `anchors the scaled desktop content and character to their intended origins` test with:

```ts
it('transforms only the schedule and independently anchors the character', () => {
  const characterCanvasRule = styles.match(/\.workspace-character-canvas\s*\{([^}]*)\}/s)?.[1] ?? '';

  expect(styles).toMatch(/\.workspace-size-reserver\s*\{[^}]*margin:\s*0\s*;/s);
  expect(styles).toMatch(/\.workspace-content-canvas\s*\{[^}]*transform:\s*scale\(var\(--workspace-scale\)\)/s);
  expect(styles).toMatch(
    /\.workspace-character-frame\s*\{[^}]*position:\s*fixed[^}]*right:\s*16px[^}]*bottom:\s*0[^}]*width:\s*var\(--workspace-character-width\)[^}]*height:\s*var\(--workspace-character-height\)[^}]*pointer-events:\s*none/s,
  );
  expect(characterCanvasRule).toMatch(/width:\s*100%/);
  expect(characterCanvasRule).toMatch(/height:\s*100%/);
  expect(characterCanvasRule).not.toMatch(/transform:\s*scale/);
  expect(styles).toMatch(/\.workspace-character\s*\{[^}]*width:\s*100%[^}]*height:\s*100%/s);
  expect(styles).toMatch(/\.workspace-character img\s*\{[^}]*object-fit:\s*contain[^}]*object-position:\s*50% 100%/s);
});
```

- [ ] **Step 2: Run the frame test and verify RED**

Run:

```powershell
npm.cmd test -- src/WorkspaceFrame.test.tsx
```

Expected: FAIL because the size reserver is centered and the character canvas still uses the shared scale transform.

- [ ] **Step 3: Implement independent desktop CSS**

Change only the desktop workspace rules in `src/styles.css` to these values:

```css
.workspace-size-reserver {
  position: relative;
  width: var(--workspace-scaled-width);
  min-height: var(--workspace-content-height);
  margin: 0;
}

.workspace-character-frame {
  position: fixed;
  right: 16px;
  bottom: 0;
  width: var(--workspace-character-width);
  height: var(--workspace-character-height);
  pointer-events: none;
  z-index: 1;
}

.workspace-character-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.workspace-character {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 100%;
  height: 100%;
}
```

Keep `.workspace-content-canvas`, `.workspace-character img`, the complete `@media (max-width: 900px)` reset, and login selectors otherwise unchanged.

- [ ] **Step 4: Run all automated verification**

Run:

```powershell
npm.cmd test
npm.cmd run build
git diff --check
```

Expected: 11 test files and 63 tests pass; TypeScript and Vite build with exit code 0; `git diff --check` reports no errors.

- [ ] **Step 5: Review the scoped branch diff**

Run:

```powershell
git diff --stat main..HEAD
git diff --check main..HEAD
git status --short --branch
```

Expected: changes are limited to `workspaceScale`, `WorkspaceFrame`, their tests, and `styles.css`; the branch has only the Task 3 working changes before commit.

- [ ] **Step 6: Commit the CSS decoupling**

```powershell
git add src/styles.css src/WorkspaceFrame.test.tsx
git commit -m "Scale schedule independently from character"
```

- [ ] **Step 7: Confirm final branch state**

Run:

```powershell
git status --short --branch
```

Expected: branch has no uncommitted files. The user will visually inspect the running local site after integration.
