# Wider Desktop Character Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enlarge Zhongli so he fills almost all of the free area to the right of the authenticated desktop schedule without overlap, cropping, or distortion.

**Architecture:** Keep the existing `1920x1080` reference workspace and shared scale calculation unchanged. Adjust only the desktop reference geometry of `.workspace-character`; the existing mobile media-query reset and login-specific selectors continue to own their current layouts.

**Tech Stack:** React 18, TypeScript, CSS custom properties/transforms, Vitest 3.

## Global Constraints

- Desktop mode remains strictly wider than `900px`; `900px` and below retain the existing mobile layout.
- The desktop character width is exactly `430px` in the reference workspace.
- The desktop character right offset is exactly `16px` in the reference workspace.
- The existing `1052px` height, `bottom: 0`, shared `--workspace-scale`, `object-fit: contain`, and `pointer-events: none` behavior remain unchanged.
- Do not modify the schedule grid, workspace scale calculation, source image, login character, Supabase code, or lesson business logic.
- Manual verification at `1366x768` remains the user's follow-up and does not block the implementation commit.

---

### Task 1: Widen the authenticated desktop character

**Files:**
- Modify: `src/WorkspaceFrame.test.tsx:121-127`
- Modify: `src/styles.css:90-96`

**Interfaces:**
- Consumes: the existing `.workspace-character` DOM hook rendered by `WorkspaceFrame`.
- Produces: a desktop CSS contract with `right: 16px`, `bottom: 0`, `width: 430px`, and `height: 1052px`.
- Preserves: the existing `@media (max-width: 900px)` reset for `.workspace-character`.

- [ ] **Step 1: Tighten the stylesheet contract test**

In `src/WorkspaceFrame.test.tsx`, replace the current `.workspace-character` assertion inside `anchors the scaled desktop content and character to their intended origins`:

```ts
expect(styles).toMatch(
  /\.workspace-character\s*\{[^}]*right:\s*16px[^}]*bottom:\s*0[^}]*width:\s*430px[^}]*height:\s*1052px/s,
);
```

This test catches a regression to the old `120px` right offset or `330px` width while also preserving the bottom anchor and height contract.

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npm.cmd test -- src/WorkspaceFrame.test.tsx
```

Expected: FAIL in `anchors the scaled desktop content and character to their intended origins` because `src/styles.css` still contains `right: 120px` and `width: 330px`.

- [ ] **Step 3: Implement the minimal desktop CSS change**

In `src/styles.css`, change only the desktop `.workspace-character` rule to:

```css
.workspace-character {
  position: absolute;
  right: 16px;
  bottom: 0;
  width: 430px;
  height: 1052px;
}
```

Do not change `.workspace-character img`, the mobile reset, or any login selector.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run:

```powershell
npm.cmd test -- src/WorkspaceFrame.test.tsx
```

Expected: PASS, 1 file and 6 tests.

- [ ] **Step 5: Run complete automated verification**

Run:

```powershell
npm.cmd test
npm.cmd run build
git diff --check
```

Expected: 11 test files and 65 tests pass; TypeScript and Vite build with exit code 0; `git diff --check` reports no errors.

- [ ] **Step 6: Review the scoped diff**

Run:

```powershell
git diff -- src/WorkspaceFrame.test.tsx src/styles.css
git status --short --branch
```

Expected: only the test assertion and the two desktop CSS values are changed, in addition to the already committed specification and plan documents.

- [ ] **Step 7: Commit the implementation**

```powershell
git add src/WorkspaceFrame.test.tsx src/styles.css
git commit -m "Enlarge desktop workspace character"
```

- [ ] **Step 8: Confirm the final branch state**

Run:

```powershell
git status --short --branch
```

Expected: `main` has no uncommitted files. The user will visually inspect `1366x768` afterward.
