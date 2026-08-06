# Expanded Schedule Width Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand the authenticated desktop schedule across the user-marked area with an approximately `16px` left inset while keeping Zhongli unchanged and above the small right-side overlap.

**Architecture:** Keep `workspaceScale.ts` as the single source of responsive desktop geometry. Add one proportional character-underlay band to the available schedule width, then use a desktop-only `.app-shell` override so the schedule panel occupies reference coordinates `16..1448` instead of `120..1448`. Preserve the existing fixed character layer, zoom normalization, mobile layout, and reference scale denominator.

**Tech Stack:** React 19, TypeScript, CSS, Vite 6, Vitest 3, happy-dom

## Global Constraints

- Apply the new shell width only to the authenticated desktop workspace at `min-width: 901px`.
- Keep `REFERENCE_SCHEDULE_RIGHT_EDGE = 1448`.
- Keep Zhongli's `2988 / 4608` aspect ratio, `30%` viewport-width cap, `24px` vertical inset, `16px` right inset, fixed positioning, dimensions, image bytes, and inverse Ctrl-zoom correction unchanged.
- Keep `CHARACTER_TRANSPARENT_LEFT_RATIO = 494 / 2988` and add one more `494 / 2988`-wide proportional band as schedule underlay.
- Keep the character above the schedule with `z-index: 1` and noninteractive with `pointer-events: none`.
- Keep the existing `max-width: 900px` mobile layout and `max-width: 760px` app-shell rule unchanged.
- Do not change schedule data, lesson behavior, controls, authentication, modals, login layout, or image assets.

---

### Task 1: Expand the calculated desktop schedule region

**Files:**
- Modify: `src/workspaceScale.test.ts`
- Modify: `src/WorkspaceFrame.test.tsx`
- Modify: `src/workspaceScale.ts`

**Interfaces:**
- Consumes: `calculateDesktopWorkspaceLayout(width: number, height: number): DesktopWorkspaceLayout`
- Consumes: `calculateZoomAwareWorkspaceLayout(width: number, height: number, currentPixelRatio: number, initialPixelRatio: number): ZoomAwareWorkspaceLayout`
- Produces: `CHARACTER_SCHEDULE_UNDERLAY_RATIO: number`
- Preserves: every existing layout return property and function signature

- [ ] **Step 1: Write failing pure geometry and integration expectations**

In `src/workspaceScale.test.ts`, rename the first two desktop test titles from `viewport-height character` to `width-capped character`. Replace their schedule expectations and the narrow desktop expectations with:

```ts
expect(layout.scheduleWidth).toBeCloseTo(1616.755020, 6);
expect(layout.scheduleScale).toBeCloseTo(1.116543522, 6);
expect(layout.scheduleHeight).toBeCloseTo(1205.867004, 6);
```

```ts
expect(layout.scheduleWidth).toBeCloseTo(1071.702811, 6);
expect(layout.scheduleScale).toBeCloseTo(0.740126251, 6);
expect(layout.scheduleHeight).toBeCloseTo(799.336351, 6);
```

```ts
expect(layout.scheduleWidth).toBeCloseTo(700.076305, 6);
expect(layout.scheduleScale).toBeCloseTo(0.483478111, 6);
```

Replace the old four-pixel-gap test with this behavior test. It uses the already exported transparent ratio so the test fails as a numerical assertion, not as a missing-import error:

```ts
it('extends one transparent-band width beneath the character layer', () => {
  const viewportWidth = 1920;
  const layout = calculateDesktopWorkspaceLayout(viewportWidth, 1080);
  const characterFrameLeft = viewportWidth - layout.characterWidth - CHARACTER_RIGHT_INSET;
  const firstVisibleCharacterPixel =
    characterFrameLeft + layout.characterWidth * CHARACTER_TRANSPARENT_LEFT_RATIO;
  const expectedUnderlay =
    layout.characterWidth * CHARACTER_TRANSPARENT_LEFT_RATIO;

  expect(
    layout.scheduleWidth - (firstVisibleCharacterPixel - SCHEDULE_CHARACTER_GAP),
  ).toBeCloseTo(expectedUnderlay, 6);
});
```

Update the 125% zoom expectations in `src/workspaceScale.test.ts`:

```ts
expect(layout.scheduleScale).toBeCloseTo(1.045896292, 6);
expect(layout.scheduleWidth).toBeCloseTo(1514.457831, 6);
expect(layout.scheduleViewportWidth).toBeCloseTo(1211.566265, 6);
```

Update the unchanged-pixel-ratio scale expectation:

```ts
expect(layout.scheduleScale).toBeCloseTo(0.869278218, 6);
```

In `src/WorkspaceFrame.test.tsx`, update the baseline desktop expectations:

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-scale'))).toBeCloseTo(1.045896292, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-scaled-width').replace('px', ''))).toBeCloseTo(1514.457831, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-scaled-height').replace('px', ''))).toBeCloseTo(1129.567996, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-viewport-width').replace('px', ''))).toBeCloseTo(1514.457831, 6);
```

Keep the existing character expectations unchanged. Update the Ctrl-zoom viewport expectation and width-only resize expectation:

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-viewport-width').replace('px', ''))).toBeCloseTo(1211.566265, 6);
```

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-scale'))).toBeCloseTo(1.327117864, 6);
```

Update the observed-content-height scale:

```ts
const scale = 0.7401262508597928;
```

- [ ] **Step 2: Run the focused tests and verify RED**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: the updated schedule-width, schedule-scale, and underlay assertions fail because the implementation still stops at the first nontransparent image pixel. Character-size assertions remain green.

- [ ] **Step 3: Add the minimal underlay calculation**

In `src/workspaceScale.ts`, add next to the existing transparent ratio:

```ts
export const CHARACTER_SCHEDULE_UNDERLAY_RATIO = 494 / 2988;
```

Inside `calculateDesktopWorkspaceLayout`, calculate the extra band immediately after `characterTransparentLeftInset`:

```ts
const characterScheduleUnderlay =
  characterWidth * CHARACTER_SCHEDULE_UNDERLAY_RATIO;
```

Add it to the existing `scheduleWidth` expression:

```ts
const scheduleWidth = Math.max(
  1,
  width
    - characterWidth
    - CHARACTER_RIGHT_INSET
    - SCHEDULE_CHARACTER_GAP
    + characterTransparentLeftInset
    + characterScheduleUnderlay,
);
```

Do not change the character width, height, right inset, scale denominator, return types, or zoom-aware inverse corrections.

- [ ] **Step 4: Run the focused tests and verify GREEN**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: both test files pass. The relationship test reports one proportional underlay band, while all character-dimension checks stay green.

- [ ] **Step 5: Commit the geometry change**

```powershell
git add -- src/workspaceScale.ts src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
git commit -m "Expand schedule beneath character edge"
```

---

### Task 2: Fill the expanded region with the desktop schedule panel

**Files:**
- Modify: `src/WorkspaceFrame.test.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: the unchanged `1920px` reference canvas and `1448px` schedule right edge from Task 1
- Produces: desktop schedule panel reference coordinates `16..1448`
- Preserves: base `.app-shell`, mobile overrides, `.layout-shell` columns, character layer, and schedule scrolling rules

- [ ] **Step 1: Add a failing desktop shell CSS contract test**

Add this test to `src/WorkspaceFrame.test.tsx`:

```ts
it('fills the marked desktop width while preserving the mobile shell', () => {
  expect(styles).toMatch(
    /@media\s*\(min-width:\s*901px\)[\s\S]*?\.app-shell\s*\{[^}]*width:\s*min\(1784px,\s*calc\(100%\s*-\s*32px\)\)[^}]*margin:\s*0\s+auto\s+0\s+16px/s,
  );
  expect(styles).toMatch(
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.app-shell\s*\{[^}]*width:\s*min\(100%\s*-\s*20px,\s*1500px\)/s,
  );
});
```

The first assertion defines the new desktop behavior. The second protects the existing mobile shell rule.

- [ ] **Step 2: Run the CSS contract test and verify RED**

Run:

```powershell
npm.cmd test -- src/WorkspaceFrame.test.tsx
```

Expected: `fills the marked desktop width while preserving the mobile shell` fails on the missing `min-width: 901px` desktop app-shell rule; the mobile assertion passes.

- [ ] **Step 3: Add the minimal desktop-only app-shell override**

In `src/styles.css`, immediately after the base `.app-shell` rule, add:

```css
@media (min-width: 901px) {
  .app-shell {
    width: min(1784px, calc(100% - 32px));
    margin: 0 auto 0 16px;
  }
}
```

Do not modify `.layout-shell`, `.character-slot`, the character layer, or either mobile media query.

- [ ] **Step 4: Run the focused CSS contract test and verify GREEN**

Run:

```powershell
npm.cmd test -- src/WorkspaceFrame.test.tsx
```

Expected: all `WorkspaceFrame` tests pass, including the desktop and mobile shell contracts.

- [ ] **Step 5: Run complete automated verification**

Run:

```powershell
npm.cmd test
npm.cmd run build
git diff --check
```

Expected: all Vitest files pass; TypeScript and Vite build succeed; whitespace validation is clean.

- [ ] **Step 6: Commit the desktop shell change**

```powershell
git add -- src/styles.css src/WorkspaceFrame.test.tsx
git commit -m "Fill expanded desktop schedule area"
```

---

### Task 3: Verify the isolated site and prepare the visual handoff

**Files:**
- Verify only; no source changes expected

**Interfaces:**
- Consumes: completed Tasks 1 and 2
- Produces: a running isolated preview and evidence for final branch review

- [ ] **Step 1: Re-run final verification from the feature branch**

Run:

```powershell
npm.cmd test
npm.cmd run build
$featureBase = (git merge-base HEAD main).Trim()
git diff --check "$featureBase..HEAD"
git status --short --branch
```

Expected: all `78` project tests pass, the build exits `0`, diff check is clean, and the feature worktree has no uncommitted files.

- [ ] **Step 2: Start an isolated preview without disturbing port 5173**

From the feature worktree, start Vite hidden on port `5174`:

```powershell
Start-Process -FilePath 'npm.cmd' -ArgumentList @('run', 'dev', '--', '--host', '127.0.0.1', '--port', '5174', '--strictPort') -WorkingDirectory (Get-Location).Path -WindowStyle Hidden
```

Verify `http://127.0.0.1:5174/` returns status `200`. Verify `/src/workspaceScale.ts` contains `CHARACTER_SCHEDULE_UNDERLAY_RATIO`, and `/src/styles.css` contains both `min-width: 901px` and `1784px`.

- [ ] **Step 3: Review the final diff against the approved design**

Confirm all of the following from the diff and test output:

- schedule panel reference coordinates are `16..1448` on desktop;
- schedule width includes exactly one additional `494 / 2988` character-width band;
- character geometry and source asset are unchanged;
- fixed z-index and pointer passthrough are preserved;
- Ctrl zoom and horizontal scrolling contracts remain tested;
- mobile and login presentation are unchanged;
- only `src/workspaceScale.ts`, `src/workspaceScale.test.ts`, `src/WorkspaceFrame.test.tsx`, and `src/styles.css` differ from the feature base.

Expected: the branch is ready for the standard local-merge, PR, or keep-branch handoff. The user performs the final visual judgment in the browser.
