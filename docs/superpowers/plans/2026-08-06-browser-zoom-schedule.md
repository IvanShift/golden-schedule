# Browser Zoom Schedule Scaling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make browser `Ctrl` zoom visibly resize the desktop schedule while Zhongli retains the same perceived size and the enlarged schedule scrolls horizontally within its own left-side region.

**Architecture:** A pure zoom-aware layout function normalizes CSS viewport dimensions with the relative `devicePixelRatio`, preserves the schedule's normalized scale, and inversely corrects character dimensions and offsets. `WorkspaceFrame` captures the session pixel-ratio baseline, publishes separate schedule-content and schedule-viewport variables, and adds a clipped inner scroll-width layer. CSS makes only the schedule region horizontally scrollable and leaves the fixed character outside that scroll container.

**Tech Stack:** React 18, TypeScript, CSS custom properties/transforms/overflow, Vitest 3, happy-dom, Vite 6.

## Global Constraints

- Treat the safe `window.devicePixelRatio` at component mount as the session baseline.
- Relative browser zoom is `currentDevicePixelRatio / initialDevicePixelRatio`; if either value or the resulting ratio is non-positive or non-finite, use `1`.
- Normalize CSS viewport width and height before invoking the existing independent desktop layout calculation.
- Keep the normalized schedule scale and content dimensions so browser zoom remains visually observable.
- Divide Zhongli's CSS width, height, and `16px` right inset by relative zoom so their perceived screen size remains stable.
- Give the schedule an outer viewport width equal to normalized available schedule width divided by relative zoom.
- Clip the transformed `1920px` canvas at the existing `1448px` schedule right edge so the obsolete empty character slot cannot create blank horizontal scrolling.
- Preserve ordinary width-resize behavior when `devicePixelRatio` is unchanged.
- Preserve the desktop breakpoint, mobile reset, login layout, schedule content, lesson logic, Supabase behavior, source images, character aspect ratio, bottom alignment, and `pointer-events: none`.
- Leave the existing local development server running for the user's final visual verification.

---

### Task 1: Add the pure zoom-aware layout contract

**Files:**
- Modify: `src/workspaceScale.ts`
- Modify: `src/workspaceScale.test.ts`

**Interfaces:**
- Produces: `ZoomAwareWorkspaceLayout` type.
- Produces: `calculateZoomAwareWorkspaceLayout(width, height, currentPixelRatio, initialPixelRatio)`.
- Reuses: `calculateDesktopWorkspaceLayout`, `DesktopWorkspaceLayout`, and `CHARACTER_RIGHT_INSET`.

- [ ] **Step 1: Add failing unit tests for browser zoom normalization**

Add `calculateZoomAwareWorkspaceLayout` to the import in `src/workspaceScale.test.ts`, then append:

```ts
describe('zoom-aware desktop workspace layout', () => {
  it('keeps normalized schedule geometry and inversely sizes the character at 125 percent zoom', () => {
    const layout = calculateZoomAwareWorkspaceLayout(1536, 864, 1.25, 1);

    expect(layout.relativeZoom).toBe(1.25);
    expect(layout.scheduleScale).toBeCloseTo(0.957067662, 6);
    expect(layout.scheduleWidth).toBeCloseTo(1385.833975, 6);
    expect(layout.scheduleViewportWidth).toBeCloseTo(1108.66718, 6);
    expect(layout.characterWidth).toBeCloseTo(401.73282, 6);
    expect(layout.characterHeight).toBeCloseTo(844.8, 6);
    expect(layout.characterRightInset).toBeCloseTo(12.8, 6);
  });

  it('uses the existing adaptive geometry when pixel ratio is unchanged', () => {
    const layout = calculateZoomAwareWorkspaceLayout(1600, 1080, 1, 1);

    expect(layout.relativeZoom).toBe(1);
    expect(layout.scheduleScale).toBeCloseTo(0.736073187, 6);
    expect(layout.scheduleViewportWidth).toBeCloseTo(layout.scheduleWidth, 6);
    expect(layout.characterRightInset).toBe(16);
  });

  it.each([
    [0, 1],
    [-1, 1],
    [Number.NaN, 1],
    [Number.POSITIVE_INFINITY, 1],
    [1, 0],
    [1, -1],
    [1, Number.NaN],
    [1, Number.POSITIVE_INFINITY],
  ])('falls back to relative zoom 1 for pixel ratios %s and %s', (current, initial) => {
    const layout = calculateZoomAwareWorkspaceLayout(1920, 1080, current, initial);

    expect(layout.relativeZoom).toBe(1);
    expect(layout.scheduleViewportWidth).toBeCloseTo(layout.scheduleWidth, 6);
    expect(layout.characterRightInset).toBe(16);
  });
});
```

- [ ] **Step 2: Run the focused unit test and verify RED**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts
```

Expected: FAIL because `calculateZoomAwareWorkspaceLayout` is not exported.

- [ ] **Step 3: Implement the pure zoom-aware calculation**

Append the type and function to `src/workspaceScale.ts`:

```ts
export type ZoomAwareWorkspaceLayout = DesktopWorkspaceLayout & {
  scheduleViewportWidth: number;
  characterRightInset: number;
  relativeZoom: number;
};

export function calculateZoomAwareWorkspaceLayout(
  width: number,
  height: number,
  currentPixelRatio: number,
  initialPixelRatio: number,
): ZoomAwareWorkspaceLayout {
  const candidateZoom =
    isPositiveFinite(currentPixelRatio) && isPositiveFinite(initialPixelRatio)
      ? currentPixelRatio / initialPixelRatio
      : 1;
  const relativeZoom = isPositiveFinite(candidateZoom) ? candidateZoom : 1;
  const normalizedLayout = calculateDesktopWorkspaceLayout(
    width * relativeZoom,
    height * relativeZoom,
  );

  return {
    ...normalizedLayout,
    scheduleViewportWidth: normalizedLayout.scheduleWidth / relativeZoom,
    characterWidth: normalizedLayout.characterWidth / relativeZoom,
    characterHeight: normalizedLayout.characterHeight / relativeZoom,
    characterRightInset: CHARACTER_RIGHT_INSET / relativeZoom,
    relativeZoom,
  };
}
```

Do not change `calculateDesktopWorkspaceLayout` or the existing breakpoint helper.

- [ ] **Step 4: Run the focused unit test and verify GREEN**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts
```

Expected: all layout tests pass.

- [ ] **Step 5: Commit the pure contract**

```powershell
git add src/workspaceScale.ts src/workspaceScale.test.ts
git commit -m "Calculate browser zoom aware workspace layout"
```

---

### Task 2: Publish zoom-aware variables and scroll-layer markup

**Files:**
- Modify: `src/WorkspaceFrame.tsx`
- Modify: `src/WorkspaceFrame.test.tsx`

**Interfaces:**
- Consumes: `calculateZoomAwareWorkspaceLayout` and `ZoomAwareWorkspaceLayout` from Task 1.
- Produces CSS variables: `--workspace-viewport-width` and `--workspace-character-right` in addition to the existing six variables.
- Produces DOM hook: `.workspace-scroll-content` between `.workspace-size-reserver` and `.workspace-content-canvas`.

- [ ] **Step 1: Make the viewport test helper control pixel ratio**

Replace `setViewport` in `src/WorkspaceFrame.test.tsx` with:

```ts
function setViewport(width: number, height: number, devicePixelRatio = 1) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  Object.defineProperty(window, 'devicePixelRatio', {
    configurable: true,
    value: devicePixelRatio,
  });
}
```

Existing tests continue to use the default ratio `1`.

- [ ] **Step 2: Add failing component tests for Ctrl zoom behavior**

Extend `publishes independent schedule and character dimensions` with baseline assertions:

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-viewport-width').replace('px', ''))).toBeCloseTo(1385.833975, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-right').replace('px', ''))).toBe(16);
expect(container.querySelector('.workspace-scroll-content')).not.toBeNull();
```

Add this test:

```tsx
it('lets browser zoom scale the schedule while inversely correcting the character', async () => {
  setViewport(1920, 1080, 1);
  await renderFrame();
  const viewport = container.querySelector<HTMLElement>('.workspace-viewport');
  const initialScheduleScale = viewport?.style.getPropertyValue('--workspace-scale');
  const initialScheduleWidth = viewport?.style.getPropertyValue('--workspace-scaled-width');

  setViewport(1536, 864, 1.25);
  await act(async () => window.dispatchEvent(new Event('resize')));

  expect(viewport?.style.getPropertyValue('--workspace-scale')).toBe(initialScheduleScale);
  expect(viewport?.style.getPropertyValue('--workspace-scaled-width')).toBe(initialScheduleWidth);
  expect(Number(viewport?.style.getPropertyValue('--workspace-viewport-width').replace('px', ''))).toBeCloseTo(1108.66718, 6);
  expect(Number(viewport?.style.getPropertyValue('--workspace-character-width').replace('px', ''))).toBeCloseTo(401.73282, 6);
  expect(Number(viewport?.style.getPropertyValue('--workspace-character-height').replace('px', ''))).toBeCloseTo(844.8, 6);
  expect(Number(viewport?.style.getPropertyValue('--workspace-character-right').replace('px', ''))).toBeCloseTo(12.8, 6);
});
```

Keep `changes only the schedule scale on a width-only resize`; because its pixel ratio stays `1`, it guards the existing adaptive resize behavior.

- [ ] **Step 3: Run the focused component test and verify RED**

Run:

```powershell
npm.cmd test -- src/WorkspaceFrame.test.tsx
```

Expected: FAIL because the new variables and scroll layer do not exist and the current component ignores pixel ratio.

- [ ] **Step 4: Capture current and initial device pixel ratios**

In `src/WorkspaceFrame.tsx`:

- add `devicePixelRatio: number` to `ViewportState`;
- create a small `getDevicePixelRatio()` helper that returns a positive finite `window.devicePixelRatio`, otherwise `1`;
- capture `const initialPixelRatio = useRef(getDevicePixelRatio()).current` once per mount;
- include `devicePixelRatio: getDevicePixelRatio()` in initial state and every resize update.

Do not add a second browser event listener; the existing `resize` event is the single update path.

- [ ] **Step 5: Publish the zoom-aware desktop layout**

Import `CHARACTER_RIGHT_INSET`, `calculateZoomAwareWorkspaceLayout`, and `type ZoomAwareWorkspaceLayout`. Extend `WorkspaceStyle` with the two new CSS variable names.

Extend the mobile fallback to satisfy `ZoomAwareWorkspaceLayout`:

```ts
const MOBILE_WORKSPACE_LAYOUT: ZoomAwareWorkspaceLayout = {
  scheduleScale: 1,
  scheduleWidth: REFERENCE_WORKSPACE_WIDTH,
  scheduleHeight: REFERENCE_WORKSPACE_HEIGHT,
  scheduleViewportWidth: REFERENCE_WORKSPACE_WIDTH,
  characterWidth: 0,
  characterHeight: 0,
  characterRightInset: CHARACTER_RIGHT_INSET,
  relativeZoom: 1,
};
```

Keep desktop detection based on `viewport.width`, then replace the desktop calculation with:

```ts
const layout = desktop
  ? calculateZoomAwareWorkspaceLayout(
      viewport.width,
      viewport.height,
      viewport.devicePixelRatio,
      initialPixelRatio,
    )
  : MOBILE_WORKSPACE_LAYOUT;
```

Add to `workspaceStyle`:

```ts
'--workspace-viewport-width': `${layout.scheduleViewportWidth}px`,
'--workspace-character-right': `${layout.characterRightInset}px`,
```

Keep `--workspace-scaled-width` as `layout.scheduleWidth` and keep content height multiplied only by `layout.scheduleScale`. Do not divide either value by relative zoom: browser page scaling must remain visible on the schedule.

- [ ] **Step 6: Add the clipped scroll-width layer to the DOM**

Change only the schedule wrapper nesting:

```tsx
<div className="workspace-size-reserver">
  <div className="workspace-scroll-content">
    <div ref={contentRef} className="workspace-content-canvas">
      {children}
    </div>
  </div>
</div>
```

Keep the character frame as a sibling of `.workspace-size-reserver`, so it cannot become part of schedule scrolling.

- [ ] **Step 7: Run focused layout and component tests**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: all focused tests pass, including normal resize and simulated 125% browser zoom.

- [ ] **Step 8: Commit the component integration**

```powershell
git add src/WorkspaceFrame.tsx src/WorkspaceFrame.test.tsx
git commit -m "Track browser zoom in workspace frame"
```

---

### Task 3: Add schedule-only horizontal overflow and clipping

**Files:**
- Modify: `src/styles.css`
- Modify: `src/WorkspaceFrame.test.tsx`

**Interfaces:**
- Consumes: `--workspace-viewport-width`, `--workspace-scaled-width`, `--workspace-content-height`, and `--workspace-character-right`.
- Produces: a schedule-only horizontal scroll container and a clipped normalized-width child.
- Preserves: the mobile reset and the unscaled fixed character structure.

- [ ] **Step 1: Replace the desktop stylesheet contract with zoom-aware assertions**

In `transforms only the schedule and independently anchors the character`, retain the character-canvas and image assertions, then replace the size-reserver and character-frame assertions with:

```ts
expect(styles).toMatch(
  /\.workspace-size-reserver\s*\{[^}]*width:\s*var\(--workspace-viewport-width\)[^}]*overflow-x:\s*auto[^}]*margin:\s*0\s*;/s,
);
expect(styles).toMatch(
  /\.workspace-scroll-content\s*\{[^}]*width:\s*var\(--workspace-scaled-width\)[^}]*min-height:\s*var\(--workspace-content-height\)[^}]*overflow-x:\s*clip/s,
);
expect(styles).toMatch(
  /\.workspace-character-frame\s*\{[^}]*position:\s*fixed[^}]*right:\s*var\(--workspace-character-right\)[^}]*bottom:\s*0[^}]*width:\s*var\(--workspace-character-width\)[^}]*height:\s*var\(--workspace-character-height\)[^}]*pointer-events:\s*none/s,
);
expect(styles).toMatch(
  /@media\s*\(max-width:\s*900px\)[\s\S]*\.workspace-scroll-content[\s\S]*overflow:\s*visible/s,
);
```

Keep the existing assertion that `.workspace-content-canvas` alone uses `transform: scale(var(--workspace-scale))`.

- [ ] **Step 2: Run the component test and verify RED**

Run:

```powershell
npm.cmd test -- src/WorkspaceFrame.test.tsx
```

Expected: FAIL because desktop CSS still uses the scaled content width directly, there is no inner clipping rule, and the character right inset is hard-coded.

- [ ] **Step 3: Implement desktop schedule overflow**

Update the desktop rules in `src/styles.css`:

```css
.workspace-size-reserver {
  position: relative;
  width: var(--workspace-viewport-width);
  min-height: var(--workspace-content-height);
  overflow-x: auto;
  margin: 0;
}

.workspace-scroll-content {
  position: relative;
  width: var(--workspace-scaled-width);
  min-height: var(--workspace-content-height);
  overflow-x: clip;
  overflow-y: visible;
}
```

The inner layer's width is exactly the scaled `1448px` schedule edge. Its horizontal clipping prevents the absolutely positioned, transformed `1920px` canvas from contributing the obsolete blank character slot to `scrollWidth`.

Change the character frame offset only:

```css
right: var(--workspace-character-right);
```

Keep all other desktop character rules unchanged.

- [ ] **Step 4: Preserve the mobile reset**

Add `.workspace-scroll-content` to the existing mobile group with `.workspace-size-reserver` and `.workspace-content-canvas`, and reset overflow:

```css
@media (max-width: 900px) {
  .workspace-size-reserver,
  .workspace-scroll-content,
  .workspace-content-canvas {
    position: static;
    width: auto;
    min-height: 0;
    overflow: visible;
    transform: none;
  }
}
```

Do not change unrelated mobile or login selectors.

- [ ] **Step 5: Run all automated verification**

Run:

```powershell
npm.cmd test
npm.cmd run build
git diff --check
```

Expected: the complete Vitest suite passes; TypeScript and Vite build with exit code `0`; whitespace validation reports no errors.

- [ ] **Step 6: Review the scoped diff**

Run:

```powershell
git diff --stat HEAD~2
git diff --check HEAD~2
git status --short --branch
```

Expected: implementation changes are limited to `workspaceScale`, `WorkspaceFrame`, their tests, and `styles.css`; only Task 3 files remain uncommitted at this point.

- [ ] **Step 7: Commit the CSS behavior**

```powershell
git add src/styles.css src/WorkspaceFrame.test.tsx
git commit -m "Scroll zoomed schedule independently"
```

---

### Task 4: Final verification and local handoff

**Files:**
- Verify only; no planned file changes.

- [ ] **Step 1: Run final verification from the committed state**

```powershell
npm.cmd test
npm.cmd run build
git diff --check HEAD~3..HEAD
git status --short --branch
```

Expected: all tests and build pass, the three implementation commits contain no whitespace errors, and the working tree is clean.

- [ ] **Step 2: Confirm the existing development server remains reachable**

Use a read-only request against the already-running local site:

```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5173/ | Select-Object StatusCode
```

Expected: status code `200`. Do not stop or restart a healthy existing server.

- [ ] **Step 3: Hand off visual checks to the user**

Ask the user to verify at `http://127.0.0.1:5173/` that:

- `Ctrl` + `+` visibly enlarges the schedule;
- `Ctrl` + `-` visibly reduces it;
- Zhongli's perceived size remains stable;
- the schedule gains horizontal scrolling when enlarged beyond the left region;
- ordinary window resizing still adapts the schedule.
