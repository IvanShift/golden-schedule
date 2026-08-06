# Shift Desktop Character Right Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move Zhongli `32px` to the right on authenticated desktop workspaces without changing schedule geometry, character size, login, or mobile presentation.

**Architecture:** Split the currently shared `16px` right inset into a schedule-layout inset of `16px` and a character-display inset of `-16px`. Keep the layout inset in the schedule-width formula and mobile fallback, while the zoom-aware desktop output publishes the display inset through the existing CSS custom property. No production CSS change is required.

**Tech Stack:** React 19, TypeScript, CSS, Vite 6, Vitest 3, happy-dom

## Global Constraints

- Move the authenticated desktop character exactly `32px` right at normal browser zoom: from `right: 16px` to `right: -16px`.
- Define `CHARACTER_LAYOUT_RIGHT_INSET = 16` and `CHARACTER_DISPLAY_RIGHT_INSET = -16`; remove the ambiguous shared `CHARACTER_RIGHT_INSET` export.
- Keep every schedule width, scale, viewport width, left inset, and `494 / 2988` underlay value unchanged.
- Keep Zhongli's width, height, aspect ratio, vertical inset, bottom alignment, image asset, `z-index: 1`, and `pointer-events: none` unchanged.
- Keep inverse Ctrl-zoom correction: publish `-12.8px` at `125%` relative zoom so the perceived shift remains `32px`.
- Keep `MOBILE_WORKSPACE_LAYOUT` at the `16px` layout inset; existing mobile CSS continues to use `right: auto`.
- Keep unauthenticated login layout and portrait unchanged.
- Do not change CSS production rules, schedule content, data, authentication, controls, or modals.

---

### Task 1: Decouple schedule reservation from character display position

**Files:**
- Modify: `src/workspaceScale.test.ts`
- Modify: `src/WorkspaceFrame.test.tsx`
- Modify: `src/workspaceScale.ts`
- Modify: `src/WorkspaceFrame.tsx`

**Interfaces:**
- Consumes: `calculateDesktopWorkspaceLayout(width: number, height: number): DesktopWorkspaceLayout`
- Consumes: `calculateZoomAwareWorkspaceLayout(width: number, height: number, currentPixelRatio: number, initialPixelRatio: number): ZoomAwareWorkspaceLayout`
- Produces: `CHARACTER_LAYOUT_RIGHT_INSET: number`
- Produces: `CHARACTER_DISPLAY_RIGHT_INSET: number`
- Removes: `CHARACTER_RIGHT_INSET`
- Preserves: all layout function signatures and return properties

- [ ] **Step 1: Write failing desktop position expectations**

In `src/workspaceScale.test.ts`, leave the existing `CHARACTER_RIGHT_INSET` import in place for the initial RED run. Update only the desktop display-position expectations:

```ts
expect(layout.characterRightInset).toBeCloseTo(-12.8, 6);
```

```ts
expect(layout.characterRightInset).toBe(-16);
```

The `-16` expectation applies both to the unchanged-pixel-ratio test and every invalid-pixel-ratio fallback case.

Add this behavior test inside `zoom-aware desktop workspace layout`:

```ts
it('moves only the character frame 32 pixels right at normal zoom', () => {
  const layout = calculateZoomAwareWorkspaceLayout(1920, 1080, 1, 1);

  expect(layout.scheduleWidth).toBeCloseTo(1514.457831, 6);
  expect(layout.scheduleScale).toBeCloseTo(1.045896292, 6);
  expect(layout.characterWidth).toBeCloseTo(576, 6);
  expect(layout.characterHeight).toBeCloseTo(888.289157, 6);
  expect(layout.characterRightInset).toBe(-16);
  expect(CHARACTER_RIGHT_INSET - layout.characterRightInset).toBe(32);
});
```

In `src/WorkspaceFrame.test.tsx`, update the desktop CSS-variable expectations:

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-character-right').replace('px', ''))).toBe(-16);
```

```ts
expect(Number(viewport?.style.getPropertyValue('--workspace-character-right').replace('px', ''))).toBeCloseTo(-12.8, 6);
```

Extend the existing CSS contract test with the already-present mobile behavior:

```ts
expect(styles).toMatch(
  /@media\s*\(max-width:\s*900px\)[\s\S]*\.workspace-character,[\s\S]*right:\s*auto/s,
);
```

- [ ] **Step 2: Run focused tests and verify RED**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: the new and updated desktop position assertions fail because the current output is `16` at normal zoom and `12.8` at `125%` zoom. Schedule and character-dimension assertions remain green.

- [ ] **Step 3: Implement the two inset responsibilities**

In `src/workspaceScale.ts`, replace:

```ts
export const CHARACTER_RIGHT_INSET = 16;
```

with:

```ts
export const CHARACTER_LAYOUT_RIGHT_INSET = 16;
export const CHARACTER_DISPLAY_RIGHT_INSET = -16;
```

Use the layout inset in `calculateDesktopWorkspaceLayout` without changing any other schedule term:

```ts
- CHARACTER_LAYOUT_RIGHT_INSET
```

Use the display inset in `calculateZoomAwareWorkspaceLayout`:

```ts
characterRightInset: CHARACTER_DISPLAY_RIGHT_INSET / relativeZoom,
```

In `src/WorkspaceFrame.tsx`, replace the `CHARACTER_RIGHT_INSET` import with `CHARACTER_LAYOUT_RIGHT_INSET` and keep the mobile fallback at `16px`:

```ts
characterRightInset: CHARACTER_LAYOUT_RIGHT_INSET,
```

Mechanically replace the `CHARACTER_RIGHT_INSET` test import and geometry reference in `src/workspaceScale.test.ts` with `CHARACTER_LAYOUT_RIGHT_INSET`. Update the new `32px` assertion without changing its behavior:

```ts
expect(CHARACTER_LAYOUT_RIGHT_INSET - layout.characterRightInset).toBe(32);
```

Do not change schedule expectations, character dimensions, CSS files, or App code.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: both test files pass with `32` focused tests. Schedule values remain exactly the pre-task values, while character right values are `-16` and `-12.8`.

- [ ] **Step 5: Run complete automated verification**

Run:

```powershell
npm.cmd test
npm.cmd run build
git diff --check
git status --short --branch
```

Expected: all `79` project tests pass, TypeScript and Vite build successfully, whitespace validation is clean, and only the four planned files are modified.

- [ ] **Step 6: Commit the character shift**

```powershell
git add -- src/workspaceScale.ts src/workspaceScale.test.ts src/WorkspaceFrame.tsx src/WorkspaceFrame.test.tsx
git commit -m "Shift desktop character right"
```

---

### Task 2: Verify the isolated preview and handoff

**Files:**
- Verify only; no source changes expected

**Interfaces:**
- Consumes: completed Task 1
- Produces: isolated preview and branch-verification evidence

- [ ] **Step 1: Re-run final branch verification**

Run:

```powershell
npm.cmd test
npm.cmd run build
$featureBase = (git merge-base HEAD main).Trim()
git diff --check "$featureBase..HEAD"
git status --short --branch
```

Expected: all `79` tests pass, the build exits `0`, diff check is clean, and the feature worktree has no uncommitted files.

- [ ] **Step 2: Start an isolated preview without disturbing port 5173**

From the feature worktree, start Vite hidden on strict port `5174`:

```powershell
Start-Process -FilePath 'npm.cmd' -ArgumentList @('run', 'dev', '--', '--host', '127.0.0.1', '--port', '5174', '--strictPort') -WorkingDirectory (Get-Location).Path -WindowStyle Hidden
```

Verify both `http://127.0.0.1:5174/` and `http://127.0.0.1:5173/` return status `200`. Verify the feature server's `/src/workspaceScale.ts` contains both `CHARACTER_LAYOUT_RIGHT_INSET = 16` and `CHARACTER_DISPLAY_RIGHT_INSET = -16`.

- [ ] **Step 3: Audit the branch against the approved design**

Confirm from the diff and test output:

- schedule geometry numbers are unchanged from the feature base;
- desktop character right inset is `-16` at normal zoom and `-12.8` at `125%` zoom;
- mobile fallback remains `16` and mobile CSS remains `right: auto`;
- character dimensions, asset, layering, pointer behavior, login, and production CSS are unchanged;
- only `src/workspaceScale.ts`, `src/workspaceScale.test.ts`, `src/WorkspaceFrame.tsx`, and `src/WorkspaceFrame.test.tsx` differ from the feature base.

Expected: the branch is ready for the standard local-merge, PR, or keep-branch handoff. The user performs the final visual judgment.
