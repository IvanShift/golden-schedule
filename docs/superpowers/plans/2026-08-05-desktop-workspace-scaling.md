# Desktop Workspace Scaling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Пропорционально масштабировать авторизованное desktop-пространство относительно `1920×1080` и закрепить Чжун Ли справа у нижнего края viewport, не меняя вход и мобильную раскладку.

**Architecture:** Чистый модуль вычисляет desktop-режим и единый коэффициент масштаба. Компонент `WorkspaceFrame` отслеживает viewport и логическую высоту содержимого, резервирует его масштабированный размер, отдельно масштабирует основное содержимое от верхнего левого угла и декоративный слой Чжун Ли от нижнего левого угла. `App` использует оболочку только в авторизованной ветке.

**Tech Stack:** React 18, TypeScript, CSS custom properties/transforms, Vitest 3, happy-dom, Vite 6.

## Global Constraints

- Эталонный desktop viewport: ровно `1920×1080` CSS-пикселей.
- Desktop-режим: ширина строго больше `900px`; `900px` и меньше сохраняют текущую мобильную раскладку.
- Масштаб: `min(viewportWidth / 1920, viewportHeight / 1080)` без верхнего ограничения `1`.
- Изменение применяется только после авторизации; экран входа не меняется.
- Расписание и Чжун Ли используют один коэффициент, но персонаж независимо закреплён у нижнего края viewport.
- Изображение не растягивается, не перехватывает клики и остаётся справа от расписания.
- Не добавлять runtime-зависимости и не менять Supabase или бизнес-логику уроков.

---

## File Map

- Create `src/workspaceScale.ts`: константы эталона и чистые функции выбора режима/масштаба.
- Create `src/workspaceScale.test.ts`: граничные и эталонные unit-тесты расчёта.
- Create `src/WorkspaceFrame.tsx`: resize/ResizeObserver lifecycle, CSS variables, desktop/mobile DOM-оболочка и декоративный персонаж.
- Create `src/WorkspaceFrame.test.tsx`: тесты resize, измерения содержимого и структуры оболочки.
- Create `src/App.workspaceScaling.test.tsx`: проверка подключения оболочки только после авторизации.
- Modify `src/App.tsx:1-20, 725-1108`: оставить login JSX без изменений; авторизованный JSX поместить в `WorkspaceFrame`; убрать прежний aside персонажа из сетки.
- Modify `src/styles.css:45-101, 906-981`: desktop-сцена, резервирование размера, отдельный нижний якорь персонажа и mobile reset.

---

### Task 1: Pure workspace scale contract

**Files:**
- Create: `src/workspaceScale.ts`
- Create: `src/workspaceScale.test.ts`

**Interfaces:**
- Produces: `REFERENCE_WORKSPACE_WIDTH = 1920`, `REFERENCE_WORKSPACE_HEIGHT = 1080`, `DESKTOP_WORKSPACE_MIN_WIDTH = 901`.
- Produces: `isDesktopWorkspace(width: number): boolean`.
- Produces: `calculateWorkspaceScale(width: number, height: number): number`.
- Consumes: no application state or browser globals.

- [ ] **Step 1: Write the failing scale tests**

```ts
import { describe, expect, it } from 'vitest';
import {
  calculateWorkspaceScale,
  isDesktopWorkspace,
} from './workspaceScale';

describe('desktop workspace scale', () => {
  it.each([
    [1920, 1080, 1],
    [1366, 768, 1366 / 1920],
    [2560, 1440, 2560 / 1920],
    [1920, 1200, 1],
    [3440, 1440, 1440 / 1080],
  ])('scales %sx%s uniformly', (width, height, expected) => {
    expect(calculateWorkspaceScale(width, height)).toBeCloseTo(expected, 6);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'falls back to one for invalid width %s',
    (width) => expect(calculateWorkspaceScale(width, 1080)).toBe(1),
  );

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'falls back to one for invalid height %s',
    (height) => expect(calculateWorkspaceScale(1920, height)).toBe(1),
  );

  it('switches to desktop only above 900px', () => {
    expect(isDesktopWorkspace(900)).toBe(false);
    expect(isDesktopWorkspace(901)).toBe(true);
  });
});
```

- [ ] **Step 2: Run the new test and verify the missing-module failure**

Run: `npm.cmd test -- src/workspaceScale.test.ts`

Expected: FAIL because `./workspaceScale` does not exist.

- [ ] **Step 3: Implement the pure contract**

```ts
export const REFERENCE_WORKSPACE_WIDTH = 1920;
export const REFERENCE_WORKSPACE_HEIGHT = 1080;
export const DESKTOP_WORKSPACE_MIN_WIDTH = 901;

function isPositiveFinite(value: number) {
  return Number.isFinite(value) && value > 0;
}

export function isDesktopWorkspace(width: number) {
  return isPositiveFinite(width) && width >= DESKTOP_WORKSPACE_MIN_WIDTH;
}

export function calculateWorkspaceScale(width: number, height: number) {
  if (!isPositiveFinite(width) || !isPositiveFinite(height)) {
    return 1;
  }

  return Math.min(
    width / REFERENCE_WORKSPACE_WIDTH,
    height / REFERENCE_WORKSPACE_HEIGHT,
  );
}
```

- [ ] **Step 4: Run the focused test**

Run: `npm.cmd test -- src/workspaceScale.test.ts`

Expected: PASS, 14 cases.

- [ ] **Step 5: Commit the scale contract**

```powershell
git add src/workspaceScale.ts src/workspaceScale.test.ts
git commit -m "Add desktop workspace scale calculation"
```

---

### Task 2: Responsive workspace frame

**Files:**
- Create: `src/WorkspaceFrame.tsx`
- Create: `src/WorkspaceFrame.test.tsx`

**Interfaces:**
- Consumes: `calculateWorkspaceScale`, `isDesktopWorkspace`, `REFERENCE_WORKSPACE_WIDTH`, `REFERENCE_WORKSPACE_HEIGHT` from Task 1.
- Produces: `WorkspaceFrame({ children, characterSrc, characterAlt }: WorkspaceFrameProps): JSX.Element`.
- Produces DOM hooks: `.workspace-viewport`, `.workspace-size-reserver`, `.workspace-content-canvas`, `.workspace-character-frame`, `.workspace-character-canvas`, `.workspace-character`.
- Produces CSS variables on `.workspace-viewport`: `--workspace-scale`, `--workspace-scaled-width`, `--workspace-scaled-height`, `--workspace-content-height`.

- [ ] **Step 1: Write failing component tests**

Use `// @vitest-environment happy-dom`, React `act`, and `createRoot`. Install a controllable `ResizeObserver` test double before rendering. The three tests must assert the following exact behavior:

```tsx
it('publishes the 1920x1080 desktop scale and scaled dimensions', async () => {
  setViewport(1920, 1080);
  await renderFrame();

  const viewport = container.querySelector<HTMLElement>('.workspace-viewport');
  expect(viewport?.dataset.workspaceMode).toBe('desktop');
  expect(viewport?.style.getPropertyValue('--workspace-scale')).toBe('1');
  expect(viewport?.style.getPropertyValue('--workspace-scaled-width')).toBe('1920px');
  expect(viewport?.style.getPropertyValue('--workspace-scaled-height')).toBe('1080px');
});

it('updates the shared scale after resize', async () => {
  setViewport(1920, 1080);
  await renderFrame();
  setViewport(1366, 768);
  await act(async () => window.dispatchEvent(new Event('resize')));

  const viewport = container.querySelector<HTMLElement>('.workspace-viewport');
  expect(Number(viewport?.style.getPropertyValue('--workspace-scale'))).toBeCloseTo(1366 / 1920, 6);
});

it('uses the unscaled mobile structure at 900px', async () => {
  setViewport(900, 768);
  await renderFrame();

  const viewport = container.querySelector<HTMLElement>('.workspace-viewport');
  expect(viewport?.dataset.workspaceMode).toBe('mobile');
  expect(container.querySelector('.workspace-character')).not.toBeNull();
});
```

The test helper `setViewport(width, height)` must redefine `window.innerWidth` and `window.innerHeight` with `configurable: true`. Add one lifecycle test that spies on `addEventListener`/`removeEventListener` and verifies the same resize handler is removed on unmount. Add one measurement test: set the mocked content canvas `scrollHeight` to `1400`, invoke the observer callback, and expect `--workspace-content-height` to equal `${1400 * scale}px` rather than the 1080px minimum.

- [ ] **Step 2: Run the component test and verify the missing-component failure**

Run: `npm.cmd test -- src/WorkspaceFrame.test.tsx`

Expected: FAIL because `./WorkspaceFrame` does not exist.

- [ ] **Step 3: Implement viewport and content measurement**

Implement `WorkspaceFrame.tsx` with these state contracts:

```ts
type ViewportState = {
  width: number;
  height: number;
};

export type WorkspaceFrameProps = PropsWithChildren<{
  characterSrc: string;
  characterAlt: string;
}>;
```

Initialize viewport state from `window.innerWidth`/`window.innerHeight`. Register one resize listener and remove it in cleanup. Use a `ResizeObserver` on `.workspace-content-canvas`; store `Math.max(REFERENCE_WORKSPACE_HEIGHT, element.scrollHeight)` as the logical content height and disconnect the observer on cleanup.

Derive values without rounding:

```ts
const desktop = isDesktopWorkspace(viewport.width);
const scale = desktop ? calculateWorkspaceScale(viewport.width, viewport.height) : 1;
const scaledWidth = REFERENCE_WORKSPACE_WIDTH * scale;
const scaledHeight = REFERENCE_WORKSPACE_HEIGHT * scale;
const scaledContentHeight = logicalContentHeight * scale;
```

Return this structure; set the four variables through a typed `CSSProperties` intersection and set `data-workspace-mode` to `desktop` or `mobile`:

```tsx
<div className="workspace-viewport" data-workspace-mode={desktop ? 'desktop' : 'mobile'} style={workspaceStyle}>
  <div className="workspace-size-reserver">
    <div ref={contentRef} className="workspace-content-canvas">
      {children}
    </div>
  </div>
  <div className="workspace-character-frame" aria-hidden="true">
    <div className="workspace-character-canvas">
      <aside className="workspace-character">
        <img src={characterSrc} alt={characterAlt} />
      </aside>
    </div>
  </div>
</div>
```

The outer character frame uses `aria-hidden`; keep a non-empty `alt` prop in the interface so mobile behavior can be revised without changing call sites. Do not import Supabase, storage, or `App` into this component.

- [ ] **Step 4: Run focused scale and frame tests**

Run: `npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx`

Expected: PASS.

- [ ] **Step 5: Commit the reusable frame**

```powershell
git add src/WorkspaceFrame.tsx src/WorkspaceFrame.test.tsx
git commit -m "Add responsive desktop workspace frame"
```

---

### Task 3: Connect only the authenticated App branch

**Files:**
- Create: `src/App.workspaceScaling.test.tsx`
- Modify: `src/App.tsx:1-20, 725-1108`

**Interfaces:**
- Consumes: `WorkspaceFrame` from Task 2.
- Preserves: existing `.app-shell`, `.layout-shell`, `.schedule-panel`, login markup, lesson modal, and student manager behavior.
- Adds: `.character-slot` as a non-interactive second grid column spacer in the authenticated layout.

- [ ] **Step 1: Write failing authenticated/login integration tests**

Create hoisted mocks for `supabase.auth.getSession`, `supabase.auth.onAuthStateChange`, `loadLessons`, `loadStudents`, and `loadCurrentAccessLevel`. Return a subscription with `unsubscribe: vi.fn()` from `onAuthStateChange`.

The unauthenticated case must return `{ data: { session: null } }` and assert:

```tsx
expect(container.querySelector('.login-shell')).not.toBeNull();
expect(container.querySelector('.workspace-viewport')).toBeNull();
expect(container.querySelector('.login-character')).not.toBeNull();
```

The authenticated case must return a truthy session, resolve storage mocks to empty arrays, and assert:

```tsx
expect(container.querySelector('.workspace-viewport')).not.toBeNull();
expect(container.querySelector('.workspace-content-canvas .app-shell')).not.toBeNull();
expect(container.querySelector('.character-slot')).not.toBeNull();
expect(container.querySelector('.layout-shell > .character-panel')).toBeNull();
expect(container.querySelector('.workspace-character img')).not.toBeNull();
```

- [ ] **Step 2: Run the integration test and verify it fails**

Run: `npm.cmd test -- src/App.workspaceScaling.test.tsx`

Expected: FAIL because authenticated `App` does not render `.workspace-viewport`.

- [ ] **Step 3: Wrap the authenticated branch**

Import `WorkspaceFrame` in `App.tsx`. Leave the `isAuthLoading` and `!isAuthenticated` returns unchanged. In the final authenticated return, insert `<WorkspaceFrame characterSrc={zhongliTeacher} characterAlt="Чжун Ли">` immediately before `<main className="app-shell">` and close `</WorkspaceFrame>` immediately after that main element. Replace only the authenticated lines

```tsx
<aside className="character-panel" aria-label="Декоративный портрет Чжун Ли">
  <img src={zhongliTeacher} alt="Чжун Ли" />
</aside>
```

with

```tsx
<div className="character-slot" aria-hidden="true" />
```

Do not move or edit the topbar, calendar, lesson modal, student manager, or login `<aside className="character-panel login-character">`.

- [ ] **Step 4: Run App and frame tests**

Run: `npm.cmd test -- src/App.workspaceScaling.test.tsx src/WorkspaceFrame.test.tsx src/App.lessonDisplay.test.tsx src/App.lessonEditing.test.tsx`

Expected: PASS.

- [ ] **Step 5: Commit authenticated integration**

```powershell
git add src/App.tsx src/App.workspaceScaling.test.tsx
git commit -m "Scale the authenticated workspace"
```

---

### Task 4: Desktop anchoring CSS and mobile reset

**Files:**
- Modify: `src/styles.css:45-101, 906-981`
- Modify: `src/WorkspaceFrame.test.tsx`

**Interfaces:**
- Consumes the DOM hooks and CSS variables from Task 2.
- Preserves the current login selectors `.login-shell`, `.login-character`, and `.login-character img`.
- Desktop character logical slot: right edge aligned with the existing centered `1680px` app shell (`120px` from the `1920px` reference edge); bottom exactly `0`.

- [ ] **Step 1: Add failing stylesheet contract assertions**

Read `src/styles.css` with `readFileSync` in `WorkspaceFrame.test.tsx` and assert the stylesheet contains dedicated rules with these declarations:

```ts
expect(styles).toMatch(/\.workspace-content-canvas\s*\{[^}]*transform:\s*scale\(var\(--workspace-scale\)\)/s);
expect(styles).toMatch(/\.workspace-character-frame\s*\{[^}]*position:\s*fixed[^}]*bottom:\s*0/s);
expect(styles).toMatch(/\.workspace-character-canvas\s*\{[^}]*transform:\s*scale\(var\(--workspace-scale\)\)[^}]*transform-origin:\s*bottom left/s);
expect(styles).toMatch(/\.workspace-character\s*\{[^}]*right:\s*120px[^}]*bottom:\s*0/s);
expect(styles).toMatch(/\.workspace-character-frame\s*\{[^}]*pointer-events:\s*none/s);
```

- [ ] **Step 2: Run the frame test and verify the CSS contract fails**

Run: `npm.cmd test -- src/WorkspaceFrame.test.tsx`

Expected: FAIL on the first missing workspace selector.

- [ ] **Step 3: Implement desktop scene CSS**

Add desktop rules with these responsibilities:

```css
.workspace-viewport {
  position: relative;
  width: 100%;
  min-height: 100vh;
  min-height: 100svh;
  overflow-x: clip;
}

.workspace-size-reserver {
  position: relative;
  width: var(--workspace-scaled-width);
  min-height: var(--workspace-content-height);
  margin: 0 auto;
}

.workspace-content-canvas {
  position: absolute;
  inset: 0 auto auto 0;
  width: 1920px;
  min-height: 1080px;
  transform: scale(var(--workspace-scale));
  transform-origin: top left;
}

.workspace-character-frame {
  position: fixed;
  left: 50%;
  bottom: 0;
  width: var(--workspace-scaled-width);
  height: var(--workspace-scaled-height);
  transform: translateX(-50%);
  pointer-events: none;
  z-index: 1;
}

.workspace-character-canvas {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 1920px;
  height: 1080px;
  transform: scale(var(--workspace-scale));
  transform-origin: bottom left;
}

.workspace-character {
  position: absolute;
  right: 120px;
  bottom: 0;
  width: 330px;
  height: 1052px;
}

.workspace-character img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: 50% 100%;
  filter: drop-shadow(0 20px 22px rgba(0, 0, 0, 0.32));
}
```

Keep `.app-shell` at its current `1680px` max width. Keep the authenticated `.layout-shell` two-column template and use `.character-slot` to reserve the existing `250–330px` right column. Restrict the old `.character-panel` rules to `.login-character` so the login view retains its current sizing.

Within the existing `@media (max-width: 900px)` block, reset the new wrapper:

```css
.workspace-size-reserver,
.workspace-content-canvas {
  position: static;
  width: auto;
  min-height: 0;
  transform: none;
}

.workspace-character-frame,
.workspace-character-canvas {
  position: static;
  width: auto;
  height: auto;
  transform: none;
}

.workspace-character {
  position: relative;
  right: auto;
  bottom: auto;
  width: auto;
  height: auto;
  min-height: 280px;
  pointer-events: none;
}

.workspace-character img {
  height: 360px;
  object-position: 50% 12%;
}

.character-slot {
  display: none;
}
```

Retain the existing `@media (max-width: 760px)` image height of `320px`, retargeted from `.character-panel img` to `.workspace-character img` while leaving `.login-character img` behavior unchanged.

- [ ] **Step 4: Run all automated verification**

Run: `npm.cmd test`

Expected: 11 test files and at least 64 tests pass: the 8 pre-existing files with 43 tests plus 3 new files with 21 or more tests.

Run: `npm.cmd run build`

Expected: TypeScript and Vite complete with exit code 0.

- [ ] **Step 5: Perform viewport verification**

Run: `npm.cmd run dev`

In browser responsive mode, inspect `1366×768`, `1920×1080`, `2560×1440`, `3440×1440`, `901×768`, and `900×768`. For each desktop viewport verify that the schedule and character change by the same ratio, the character is right of the schedule with its feet at the viewport bottom, no horizontal scrollbar appears, and lesson/student modals remain clickable. At `900×768`, verify the existing stacked layout. Sign out and verify the login screen is visually unchanged.

- [ ] **Step 6: Commit CSS and verification coverage**

```powershell
git add src/styles.css src/WorkspaceFrame.test.tsx
git commit -m "Anchor scaled workspace character to viewport"
```

- [ ] **Step 7: Confirm final branch state**

Run: `git status --short --branch`

Expected: branch `feature/lesson-duration-pricing` with no uncommitted files.
