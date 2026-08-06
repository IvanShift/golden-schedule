# Ultimate Zhongli Image Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Use the user-provided transparent `ultimate.png` for every Zhongli portrait, preserve its real proportions, and reduce the desktop gap to the schedule to `4px`.

**Architecture:** `App` continues to share one imported image between login and authenticated workspace views. The pure workspace geometry receives the new exact source aspect ratio and smaller gap; existing responsive, Ctrl-zoom, scrolling, and rendering code remains unchanged. Unit and integration expectations are updated before the two production constants and asset import are changed.

**Tech Stack:** React 18, TypeScript, Vite image imports, Vitest 3, happy-dom, CSS `object-fit: contain`.

## Global Constraints

- Use the existing user-provided file `src/assets/ultimate.png` as supplied; do not edit, recompress, crop, or recolor it.
- Use `ultimate.png` in both the unauthenticated login portrait and authenticated `WorkspaceFrame` portrait.
- Set `CHARACTER_ASPECT_RATIO` to exactly `2988 / 4608`.
- Set `SCHEDULE_CHARACTER_GAP` to exactly `4`.
- Keep the `16px` character right inset, `42%` viewport-width cap, `24px` vertical inset, and `1448px` schedule reference edge unchanged.
- Preserve `object-fit: contain`, drop shadow, bottom workspace alignment, login positioning, browser Ctrl-zoom normalization, horizontal schedule scrolling, mobile layout, modal portals, data, and authentication.
- Preserve the user's untracked `src/assets/ultimate.png` throughout setup and include it only in the implementation commit.
- Leave the local development server running for the user's visual comparison.

---

### Task 1: Replace the shared portrait and update its geometry

**Files:**
- Add: `src/assets/ultimate.png` (existing user-provided binary; no content modification)
- Modify: `src/App.tsx`
- Modify: `src/App.workspaceScaling.test.tsx`
- Modify: `src/workspaceScale.ts`
- Modify: `src/workspaceScale.test.ts`
- Modify: `src/WorkspaceFrame.test.tsx`

**Interfaces:**
- Consumes: the existing `WorkspaceFrame` `characterSrc` prop and existing login `<img>`.
- Produces: the unchanged `zhongliTeacher` module binding backed by `./assets/ultimate.png`.
- Produces: `CHARACTER_ASPECT_RATIO = 2988 / 4608` and `SCHEDULE_CHARACTER_GAP = 4` for all existing layout functions.

- [ ] **Step 1: Add failing integration assertions for the shared image**

In `src/App.workspaceScaling.test.tsx`, extend the unauthenticated test after its existing login-character assertion:

```tsx
const loginImage = container.querySelector<HTMLImageElement>('.login-character img');
expect(loginImage?.getAttribute('src')).toContain('ultimate.png');
```

Extend the authenticated workspace test after its existing workspace-character assertion:

```tsx
const workspaceImage = container.querySelector<HTMLImageElement>('.workspace-character img');
expect(workspaceImage?.getAttribute('src')).toContain('ultimate.png');
```

- [ ] **Step 2: Update pure layout expectations to the approved geometry**

In `src/workspaceScale.test.ts`, replace the geometry expectations with these exact values:

```ts
// calculateDesktopWorkspaceLayout(2048, 1080)
expect(layout.characterWidth).toBeCloseTo(684.75, 6);
expect(layout.characterHeight).toBeCloseTo(1056, 6);
expect(layout.scheduleWidth).toBeCloseTo(1343.25, 6);
expect(layout.scheduleScale).toBeCloseTo(0.92765884, 6);
expect(layout.scheduleHeight).toBeCloseTo(1001.871547, 6);

// calculateDesktopWorkspaceLayout(1366, 768)
expect(layout.characterWidth).toBeCloseTo(482.4375, 6);
expect(layout.characterHeight).toBeCloseTo(744, 6);
expect(layout.scheduleWidth).toBeCloseTo(863.5625, 6);
expect(layout.scheduleScale).toBeCloseTo(0.596382942, 6);
expect(layout.scheduleHeight).toBeCloseTo(644.093577, 6);

// calculateDesktopWorkspaceLayout(901, 1080), width-capped character
expect(layout.characterWidth).toBeCloseTo(378.42, 6);
expect(layout.characterHeight).toBeCloseTo(583.58747, 6);
expect(layout.scheduleWidth).toBeCloseTo(502.58, 6);
expect(layout.scheduleScale).toBeCloseTo(0.347085635, 6);
```

Update the 125% zoom test for `calculateZoomAwareWorkspaceLayout(1536, 864, 1.25, 1)`:

```ts
expect(layout.relativeZoom).toBe(1.25);
expect(layout.scheduleScale).toBeCloseTo(0.83926105, 6);
expect(layout.scheduleWidth).toBeCloseTo(1215.25, 6);
expect(layout.scheduleViewportWidth).toBeCloseTo(972.2, 6);
expect(layout.characterWidth).toBeCloseTo(547.8, 6);
expect(layout.characterHeight).toBeCloseTo(844.8, 6);
expect(layout.characterRightInset).toBeCloseTo(12.8, 6);
```

Update the unchanged-DPR `1600×1080` test schedule scale to:

```ts
expect(layout.scheduleScale).toBeCloseTo(0.627071823, 6);
```

Keep its schedule viewport equality and `16px` right-inset assertions unchanged.

- [ ] **Step 3: Update component geometry expectations**

In `src/WorkspaceFrame.test.tsx`, update the initial `1920×1080` expectations:

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-scale'))).toBeCloseTo(0.83926105, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-scaled-width').replace('px', ''))).toBeCloseTo(1215.25, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-scaled-height').replace('px', ''))).toBeCloseTo(906.401934, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-width').replace('px', ''))).toBeCloseTo(684.75, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-height').replace('px', ''))).toBeCloseTo(1056, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-viewport-width').replace('px', ''))).toBeCloseTo(1215.25, 6);
```

Update the simulated 125% Ctrl-zoom expectations:

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-viewport-width').replace('px', ''))).toBeCloseTo(972.2, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-width').replace('px', ''))).toBeCloseTo(547.8, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-height').replace('px', ''))).toBeCloseTo(844.8, 6);
expect(Number(viewport?.style.getPropertyValue('--workspace-character-right').replace('px', ''))).toBeCloseTo(12.8, 6);
```

The new wider source reaches the existing `42%` cap at `1600px`, so keep the width-only invariance contract meaningful by changing that component test resize from `1600×1080` to `1800×1080` and expect:

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-scale'))).toBeCloseTo(0.756388122, 6);
```

The character width and height must remain equal to their initial `1920×1080` values in that test.

Update the observed-content-height test at `1366×768`:

```ts
const scale = 0.5963829419889503;
expect(Number(viewport?.style.getPropertyValue('--workspace-content-height').replace('px', ''))).toBeCloseTo(1400 * scale, 6);
```

- [ ] **Step 4: Run the focused tests and verify RED**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx src/App.workspaceScaling.test.tsx
```

Expected: geometry tests fail against the old `865 / 1819` ratio and `16px` gap; both image assertions fail because `App` still renders `zhongli-teacher-clean.png`.

- [ ] **Step 5: Implement the minimal asset and geometry change**

In `src/App.tsx`, change only the image import:

```ts
import zhongliTeacher from './assets/ultimate.png';
```

In `src/workspaceScale.ts`, change only these two constants:

```ts
export const CHARACTER_ASPECT_RATIO = 2988 / 4608;
export const SCHEDULE_CHARACTER_GAP = 4;
```

Do not modify CSS or layout algorithms.

- [ ] **Step 6: Run the focused tests and verify GREEN**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx src/App.workspaceScaling.test.tsx
```

Expected: all focused files pass, including login/authenticated asset assertions, normal resize, and Ctrl-zoom behavior.

- [ ] **Step 7: Run the complete verification suite**

Run:

```powershell
npm.cmd test
npm.cmd run build
git diff --check
git status --short
```

Expected: all Vitest files pass; TypeScript and Vite production build succeed; whitespace validation is clean; changed files are limited to the six files listed for this task, including the new binary asset.

- [ ] **Step 8: Commit the implementation**

```powershell
git add -- src/assets/ultimate.png src/App.tsx src/App.workspaceScaling.test.tsx src/workspaceScale.ts src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
git commit -m "Use transparent Zhongli portrait"
```

---

### Task 2: Final local handoff

**Files:**
- Verify only; no planned file changes.

**Interfaces:**
- Consumes: the committed Task 1 result.
- Produces: a verified running local site for user inspection.

- [ ] **Step 1: Verify the committed state**

```powershell
npm.cmd test
npm.cmd run build
git diff --check HEAD^..HEAD
git status --short --branch
```

Expected: all tests and build pass, the implementation commit has no whitespace errors, and the working tree is clean.

- [ ] **Step 2: Confirm the existing local server remains reachable**

```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5173/ | Select-Object StatusCode
```

Expected: status code `200`. Do not stop or restart a healthy server.

- [ ] **Step 3: Hand off the visual comparison**

Ask the user to reload `http://127.0.0.1:5173/` and inspect both the login page and authenticated schedule at normal zoom and with Ctrl `+` / `-`.
