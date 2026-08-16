# Header Visual Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Increase the header slogan to `16px` and replace the colored Mora artwork with a simple monochrome coin outline that matches the neighboring controls.

**Architecture:** Keep the change inside the existing `App` header and global stylesheet. The price toggle remains the same React state boundary; only its SVG presentation and explicit pressed-state accessibility change. Static stylesheet contracts and a focused happy-dom integration test protect the visual and behavioral requirements.

**Tech Stack:** React 18, TypeScript, CSS, inline SVG, Vitest, happy-dom.

## Global Constraints

- Keep the exact slogan text `Контракты соблюдаются, уроки выполняются`.
- Set `.hero-line` to exactly `16px`; preserve its current weight, color, desktop alignment, and mobile alignment.
- Render the Mora as one outlined circle and one four-point star path in a `20px` monochrome SVG.
- Use `fill="none"` and `stroke="currentColor"`; do not use gradients, colored fills, or drop shadows.
- Preserve the price toggle's `title` and `aria-label` behavior and add `aria-pressed={showPrices}`.
- Do not change button dimensions, header ordering, price calculations, theme behavior, or dependencies.

---

## File Structure

- Modify `src/styles.css`: increase the slogan size and replace legacy Mora artwork rules with minimal icon sizing.
- Modify `src/themeStyles.test.ts`: protect the `16px` slogan and minimal `20px` Mora stylesheet contract.
- Modify `src/App.tsx`: replace the colored SVG with the selected outline coin and expose the pressed state.
- Create `src/App.headerVisuals.test.tsx`: verify the real rendered icon structure and price-toggle accessibility behavior.

### Task 1: Increase the header slogan

**Files:**
- Modify: `src/themeStyles.test.ts`
- Modify: `src/styles.css:449-454`

**Interfaces:**
- Consumes: the existing `.hero-line` element rendered by `App`.
- Produces: the stylesheet contract `.hero-line { font-size: 16px; }` while leaving all other hero properties intact.

- [ ] **Step 1: Add the failing slogan typography contract**

Append this test inside `describe('theme stylesheet contract', ...)` in `src/themeStyles.test.ts`:

```ts
it('gives the header slogan the approved stronger size', () => {
  expect(styles).toMatch(/\.hero-line\s*\{[^}]*font-size:\s*16px;/s);
});
```

This catches a regression back to the current `14px` or any other size without coupling to unrelated header styles.

- [ ] **Step 2: Run the focused test and confirm RED**

Run: `npm.cmd test -- src/themeStyles.test.ts -t "header slogan"`

Expected: FAIL because `.hero-line` still contains `font-size: 14px`.

- [ ] **Step 3: Make the minimal stylesheet change**

In `src/styles.css`, change only the size declaration:

```css
.hero-line {
  color: var(--text-secondary);
  font-size: 16px;
  font-weight: 800;
  text-align: right;
}
```

Do not change the mobile `.hero-line { text-align: left; }` override.

- [ ] **Step 4: Run the focused stylesheet tests and confirm GREEN**

Run: `npm.cmd test -- src/themeStyles.test.ts`

Expected: PASS with all stylesheet-contract tests green.

- [ ] **Step 5: Commit the slogan change**

```powershell
git add -- src/styles.css src/themeStyles.test.ts
git commit -m "Increase header slogan size"
```

### Task 2: Replace the Mora artwork with an outline coin

**Files:**
- Create: `src/App.headerVisuals.test.tsx`
- Modify: `src/themeStyles.test.ts`
- Modify: `src/App.tsx:1109-1141`
- Modify: `src/styles.css:508-544`

**Interfaces:**
- Consumes: `showPrices: boolean` and its existing toggle handler in `App`.
- Produces: `.mora-icon` as a `24 × 24` viewBox rendered at `20px`, containing one `<circle>` and one `<path>`.
- Produces: `aria-pressed="false" | "true"` on `.price-toggle-button`.

- [ ] **Step 1: Write the failing rendered-header tests**

Create `src/App.headerVisuals.test.tsx`:

```tsx
// @vitest-environment happy-dom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabaseClient', () => ({
  supabase: null,
}));

import { App } from './App';

class TestResizeObserver implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe('header visual controls', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    globalThis.ResizeObserver = TestResizeObserver;
    localStorage.clear();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders the Mora as a monochrome outline coin', () => {
    const icon = container.querySelector<SVGElement>('.mora-icon');

    expect(icon).not.toBeNull();
    expect(icon?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(icon?.getAttribute('fill')).toBe('none');
    expect(icon?.getAttribute('stroke')).toBe('currentColor');
    expect(icon?.querySelectorAll('circle')).toHaveLength(1);
    expect(icon?.querySelectorAll('path')).toHaveLength(1);
    expect(icon?.querySelector('defs, radialGradient, linearGradient, stop')).toBeNull();
  });

  it('reports whether price display is pressed while preserving its label behavior', async () => {
    const priceToggle = container.querySelector<HTMLButtonElement>('.price-toggle-button');

    expect(priceToggle?.getAttribute('aria-label')).toBe('Показать цены');
    expect(priceToggle?.getAttribute('aria-pressed')).toBe('false');

    await act(async () => priceToggle?.click());

    expect(priceToggle?.getAttribute('aria-label')).toBe('Скрыть цены');
    expect(priceToggle?.getAttribute('aria-pressed')).toBe('true');
  });
});
```

- [ ] **Step 2: Add the failing minimal-icon stylesheet contract**

Append this test inside `describe('theme stylesheet contract', ...)` in `src/themeStyles.test.ts`:

```ts
it('keeps the Mora icon minimal and aligned with neighboring controls', () => {
  expect(styles).toMatch(/\.mora-icon\s*\{[^}]*width:\s*20px;[^}]*height:\s*20px;[^}]*display:\s*block;/s);
  expect(styles).not.toMatch(/\.mora-(star|mark|cut|inner-ring)\s*\{/);
  expect(styles).not.toMatch(/\.mora-icon\s*\{[^}]*drop-shadow/s);
});
```

- [ ] **Step 3: Run the icon tests and confirm RED**

Run:

```powershell
npm.cmd test -- src/App.headerVisuals.test.tsx src/themeStyles.test.ts -t "Mora|price display"
```

Expected failures:

- the current SVG has a `64 × 64` viewBox, gradients, three circles, and multiple paths;
- the price button has no `aria-pressed`;
- `.mora-icon` is `26px` and uses a drop shadow;
- legacy `.mora-star`, `.mora-mark`, `.mora-cut`, and `.mora-inner-ring` rules still exist.

- [ ] **Step 4: Replace the SVG and add the pressed state**

Replace the current price-toggle button body in `src/App.tsx` with:

```tsx
<button
  type="button"
  className="price-toggle-button"
  onClick={() => setShowPrices((currentValue) => !currentValue)}
  title={showPrices ? 'Скрыть цены' : 'Показать цены'}
  aria-label={showPrices ? 'Скрыть цены' : 'Показать цены'}
  aria-pressed={showPrices}
>
  <svg
    className="mora-icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="8" />
    <path d="M12 6.5 13.5 10.5 17.5 12 13.5 13.5 12 17.5 10.5 13.5 6.5 12 10.5 10.5Z" />
  </svg>
</button>
```

The SVG geometry is the approved outline-coin mockup: one coin perimeter and one four-point star.

- [ ] **Step 5: Replace the legacy Mora stylesheet rules**

Replace `.mora-icon` and remove `.mora-star`, `.mora-mark`, `.mora-cut`, and `.mora-inner-ring` from `src/styles.css`:

```css
.mora-icon {
  width: 20px;
  height: 20px;
  display: block;
  pointer-events: none;
}
```

Do not alter `.price-toggle-button`, shared button hover, or focus styles.

- [ ] **Step 6: Run focused visual and behavioral tests**

Run:

```powershell
npm.cmd test -- src/App.headerVisuals.test.tsx src/themeStyles.test.ts src/App.theme.test.tsx src/App.price.test.tsx src/textEncoding.test.ts
```

Expected: PASS. The icon is monochrome and minimal, the toggle exposes its state, both themes still switch, price inputs still work, and Russian text remains valid UTF-8.

- [ ] **Step 7: Commit the Mora icon change**

```powershell
git add -- src/App.tsx src/styles.css src/themeStyles.test.ts src/App.headerVisuals.test.tsx
git commit -m "Simplify Mora price toggle icon"
```

### Task 3: Full verification and visual review

**Files:**
- Verify: `src/App.tsx`
- Verify: `src/styles.css`
- Verify: `src/themeStyles.test.ts`
- Verify: `src/App.headerVisuals.test.tsx`

**Interfaces:**
- Consumes: the completed header visual changes from Tasks 1 and 2.
- Produces: a clean, reviewed feature branch ready for integration.

- [ ] **Step 1: Run the complete automated suite**

Run: `npm.cmd test`

Expected: all test files pass with zero failed tests.

- [ ] **Step 2: Build the production bundle**

Run: `npm.cmd run build`

Expected: TypeScript and Vite complete successfully and emit `dist/`.

- [ ] **Step 3: Check patch hygiene and scope**

Run:

```powershell
git diff --check
git status --short
git diff --stat main...HEAD
```

Expected: no whitespace errors; only the approved spec/plan, header code, stylesheet, and focused tests are present.

- [ ] **Step 4: Review the running site at desktop and mobile widths**

With `npm.cmd run dev` running:

1. Open the authenticated schedule in the light theme.
2. Confirm the slogan is visibly larger but stays on one line at the normal desktop workspace width.
3. Confirm the outline coin is the same visual weight as the theme, users, and logout icons.
4. Toggle price display and confirm the button label and pressed state change together.
5. Switch to the dark theme and confirm the coin inherits the dark-theme foreground color.
6. Narrow the viewport below `760px` and confirm the slogan remains left-aligned without overlapping controls.

- [ ] **Step 5: Request final review and finish the branch**

Use `superpowers:requesting-code-review`, then `superpowers:verification-before-completion`, and finally `superpowers:finishing-a-development-branch`. Do not push or publish without the user's explicit choice.
