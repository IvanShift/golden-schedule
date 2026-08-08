# Dark Character Overlap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let only the dark-theme Zhongli artwork overlap the desktop schedule by 60 CSS pixels while preserving the light theme, schedule geometry, character size, zoom behavior, and mobile layout.

**Architecture:** Extend the existing zoom-aware workspace calculation with an optional apparent-overlap input. Keep the calculation responsible for alpha-aware positioning, pass the value through `WorkspaceFrame`, and make the value theme-specific in `CHARACTER_ARTWORK`; no CSS transform or image edit is introduced.

**Tech Stack:** TypeScript, React 19, Vitest, happy-dom, Vite.

## Global Constraints

- Apply a 60 CSS-pixel overlap only to the dark theme on desktop widths above 900 pixels.
- Keep the dark character width, height, source asset, and right/bottom anchoring model unchanged.
- Keep schedule width and scaling unchanged.
- Keep the light theme's existing 4-pixel separation unchanged.
- Keep the existing mobile layout at 900 pixels and below unchanged.
- Preserve a constant apparent 60-pixel overlap through browser Ctrl `+` / `-` zoom.
- Invalid overlap inputs—negative values, `NaN`, or infinities—must fall back to zero overlap and the existing 4-pixel separation.
- Do not modify CSS, portrait assets, palette, application data, dependencies, port 5173, publishing state, or deployment state.
- Use TDD: observe each new focused assertion fail for the intended reason before changing production code.

---

### Task 1: Add a zoom-stable overlap input to workspace geometry

**Files:**
- Modify: `src/workspaceScale.test.ts:89-218`
- Modify: `src/workspaceScale.ts:83-122`
- Test: `src/workspaceScale.test.ts`

**Interfaces:**
- Consumes: `calculateZoomAwareWorkspaceLayout(width, height, currentPixelRatio, initialPixelRatio, characterVisibleLeftRatio?)`
- Produces: `calculateZoomAwareWorkspaceLayout(width, height, currentPixelRatio, initialPixelRatio, characterVisibleLeftRatio?, characterScheduleOverlap?)`
- Preserves: every existing return field and the existing default light placement

- [ ] **Step 1: Add failing overlap and fallback tests**

Import no new production constants. Add these tests inside `describe('zoom-aware desktop workspace layout', ...)`:

```ts
it('places the first visible character pixel 60 CSS pixels inside the schedule', () => {
  const viewportWidth = 1920;
  const overlap = 60;
  const defaultLayout = calculateZoomAwareWorkspaceLayout(viewportWidth, 1080, 1, 1);
  const layout = calculateZoomAwareWorkspaceLayout(
    viewportWidth,
    1080,
    1,
    1,
    CHARACTER_VISIBLE_LEFT_RATIO,
    overlap,
  );
  const firstVisibleCharacterPixel =
    viewportWidth
    - layout.characterWidth
    - layout.characterRightInset
    + layout.characterWidth * CHARACTER_VISIBLE_LEFT_RATIO;

  expect(layout.scheduleWidth).toBe(defaultLayout.scheduleWidth);
  expect(layout.scheduleScale).toBe(defaultLayout.scheduleScale);
  expect(layout.characterWidth).toBe(defaultLayout.characterWidth);
  expect(layout.characterHeight).toBe(defaultLayout.characterHeight);
  expect(firstVisibleCharacterPixel).toBeCloseTo(
    layout.scheduleViewportWidth - overlap,
    6,
  );
});

it('keeps the dark overlap at 60 CSS pixels through browser zoom', () => {
  const viewportWidth = 1536;
  const overlap = 60;
  const layout = calculateZoomAwareWorkspaceLayout(
    viewportWidth,
    864,
    1.25,
    1,
    CHARACTER_VISIBLE_LEFT_RATIO,
    overlap,
  );
  const firstVisibleCharacterPixel =
    viewportWidth
    - layout.characterWidth
    - layout.characterRightInset
    + layout.characterWidth * CHARACTER_VISIBLE_LEFT_RATIO;

  expect(firstVisibleCharacterPixel).toBeCloseTo(
    layout.scheduleViewportWidth - overlap,
    6,
  );
  expect(layout.characterWidth).toBeCloseTo(460.8, 6);
  expect(layout.characterHeight).toBeCloseTo(710.631325, 6);
});

it.each([-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
  'falls back to the default gap for invalid overlap %s',
  (invalidOverlap) => {
    const viewportWidth = 1920;
    const defaultLayout = calculateZoomAwareWorkspaceLayout(viewportWidth, 1080, 1, 1);
    const layout = calculateZoomAwareWorkspaceLayout(
      viewportWidth,
      1080,
      1,
      1,
      CHARACTER_VISIBLE_LEFT_RATIO,
      invalidOverlap,
    );

    expect(layout.characterRightInset).toBeCloseTo(
      defaultLayout.characterRightInset,
      12,
    );
  },
);
```

- [ ] **Step 2: Run the geometry test and verify RED**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts
```

Expected: TypeScript/Vitest fails because `calculateZoomAwareWorkspaceLayout` does not yet accept or apply a sixth overlap argument; the first-visible-pixel assertions still observe the default 4-pixel separation.

- [ ] **Step 3: Implement the minimal safe overlap calculation**

Append `characterScheduleOverlap = 0` to the function parameters in `src/workspaceScale.ts`, then replace the fixed gap term in the right-inset calculation:

```ts
export function calculateZoomAwareWorkspaceLayout(
  width: number,
  height: number,
  currentPixelRatio: number,
  initialPixelRatio: number,
  characterVisibleLeftRatio = CHARACTER_VISIBLE_LEFT_RATIO,
  characterScheduleOverlap = 0,
): ZoomAwareWorkspaceLayout {
  // existing zoom and layout calculation remains unchanged
  const safeCharacterScheduleOverlap =
    Number.isFinite(characterScheduleOverlap) && characterScheduleOverlap > 0
      ? characterScheduleOverlap
      : 0;
  const normalizedCharacterScheduleOffset =
    safeCharacterScheduleOverlap > 0
      ? -safeCharacterScheduleOverlap * relativeZoom
      : SCHEDULE_CHARACTER_GAP;
  const normalizedCharacterVisibleLeftInset =
    normalizedLayout.characterWidth * safeCharacterVisibleLeftRatio;
  const normalizedCharacterRightInset =
    normalizedViewportWidth
    - normalizedLayout.characterWidth
    + normalizedCharacterVisibleLeftInset
    - normalizedLayout.scheduleWidth
    - normalizedCharacterScheduleOffset;

  // existing return remains unchanged
}
```

Keep the existing visible-left-ratio validation and return shape intact.

- [ ] **Step 4: Run focused and neighboring geometry tests**

Run:

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: PASS. Existing default-gap, resize, zoom, and mobile tests remain green; the new overlap tests prove constant apparent overlap and unchanged dimensions.

- [ ] **Step 5: Commit the geometry API**

```powershell
git add -- src/workspaceScale.ts src/workspaceScale.test.ts
git diff --cached --check
git commit -m "Support controlled character overlap"
```

---

### Task 2: Wire the 60-pixel overlap only to the dark artwork

**Files:**
- Modify: `src/characterArtwork.test.ts:1-25`
- Modify: `src/characterArtwork.ts:6-23`
- Modify: `src/WorkspaceFrame.test.tsx:41-113`
- Modify: `src/WorkspaceFrame.tsx:23-107`
- Modify: `src/App.theme.test.tsx:47-116`
- Modify: `src/App.tsx:792-797`
- Test: `src/characterArtwork.test.ts`
- Test: `src/WorkspaceFrame.test.tsx`
- Test: `src/App.theme.test.tsx`

**Interfaces:**
- Consumes: the sixth `characterScheduleOverlap` argument added in Task 1
- Produces: `CharacterArtwork.scheduleOverlap: number` and `WorkspaceFrameProps.characterScheduleOverlap?: number`
- Preserves: login layout, mobile layout, light-theme placement, schedule dimensions, character dimensions, and both asset paths

- [ ] **Step 1: Add failing theme-configuration assertions**

Extend the first test in `src/characterArtwork.test.ts`:

```ts
expect(CHARACTER_ARTWORK.light.scheduleOverlap).toBe(0);
expect(CHARACTER_ARTWORK.dark.scheduleOverlap).toBe(60);
```

Run:

```powershell
npm.cmd test -- src/characterArtwork.test.ts
```

Expected: FAIL because `scheduleOverlap` does not exist on either artwork configuration.

- [ ] **Step 2: Add the theme-specific artwork values**

Update `CharacterArtwork` and the two records:

```ts
export type CharacterArtwork = {
  src: string;
  alt: string;
  visibleLeftRatio: number;
  scheduleOverlap: number;
};

export const CHARACTER_ARTWORK: Record<Theme, CharacterArtwork> = {
  light: {
    src: lightZhongli,
    alt: 'Чжун Ли',
    visibleLeftRatio: CHARACTER_VISIBLE_LEFT_RATIO,
    scheduleOverlap: 0,
  },
  dark: {
    src: darkZhongli,
    alt: 'Чжун Ли',
    visibleLeftRatio: CHARACTER_VISIBLE_LEFT_RATIO,
    scheduleOverlap: 60,
  },
};
```

- [ ] **Step 3: Add a failing `WorkspaceFrame` overlap test**

Extend the existing workspace-scale import in `src/WorkspaceFrame.test.tsx`:

```ts
import {
  CHARACTER_VISIBLE_LEFT_RATIO,
  SCHEDULE_CHARACTER_GAP,
} from './workspaceScale';
```

Change the helper signature and pass the new prop:

```ts
async function renderFrame(
  characterVisibleLeftRatio?: number,
  characterScheduleOverlap?: number,
) {
  await act(async () => {
    root.render(
      <WorkspaceFrame
        characterSrc="character.png"
        characterAlt="Tutor character"
        characterVisibleLeftRatio={characterVisibleLeftRatio}
        characterScheduleOverlap={characterScheduleOverlap}
      >
        <main>Schedule</main>
      </WorkspaceFrame>,
    );
  });
}
```

Add:

```ts
it('publishes a 60px visible overlap without changing character dimensions', async () => {
  setViewport(1920, 1080);
  await renderFrame(CHARACTER_VISIBLE_LEFT_RATIO, 60);

  const viewport = container.querySelector<HTMLElement>('.workspace-viewport');
  const scheduleWidth = Number(
    viewport?.style.getPropertyValue('--workspace-viewport-width').replace('px', ''),
  );
  const characterWidth = Number(
    viewport?.style.getPropertyValue('--workspace-character-width').replace('px', ''),
  );
  const characterRight = Number(
    viewport?.style.getPropertyValue('--workspace-character-right').replace('px', ''),
  );
  const firstVisiblePixel =
    1920
    - characterWidth
    - characterRight
    + characterWidth * CHARACTER_VISIBLE_LEFT_RATIO;

  expect(characterWidth).toBeCloseTo(576, 6);
  expect(firstVisiblePixel).toBeCloseTo(scheduleWidth - 60, 6);
});
```

Run:

```powershell
npm.cmd test -- src/WorkspaceFrame.test.tsx
```

Expected: FAIL at type-check/behavior because `WorkspaceFrame` does not yet accept or forward `characterScheduleOverlap`.

- [ ] **Step 4: Forward overlap through `WorkspaceFrame`**

Add the optional prop and default it to zero:

```ts
export type WorkspaceFrameProps = PropsWithChildren<{
  characterSrc: string;
  characterAlt: string;
  characterVisibleLeftRatio?: number;
  characterScheduleOverlap?: number;
}>;

export function WorkspaceFrame({
  children,
  characterSrc,
  characterAlt,
  characterVisibleLeftRatio = CHARACTER_VISIBLE_LEFT_RATIO,
  characterScheduleOverlap = 0,
}: WorkspaceFrameProps): JSX.Element {
```

Pass it as the sixth argument:

```ts
const layout = desktop
  ? calculateZoomAwareWorkspaceLayout(
      viewport.width,
      viewport.height,
      viewport.devicePixelRatio,
      initialPixelRatio,
      characterVisibleLeftRatio,
      characterScheduleOverlap,
    )
  : MOBILE_WORKSPACE_LAYOUT;
```

- [ ] **Step 5: Add a failing authenticated theme-switch regression**

In `src/App.theme.test.tsx`, import:

```ts
import { CHARACTER_VISIBLE_LEFT_RATIO, SCHEDULE_CHARACTER_GAP } from './workspaceScale';
```

At the beginning of the authenticated theme test, set a stable desktop viewport:

```ts
Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1920 });
Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1080 });
Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 1 });
```

After the initial dark render, capture the workspace dimensions and assert the dark first pixel:

```ts
const scheduleWidth = Number(
  workspace?.style.getPropertyValue('--workspace-viewport-width').replace('px', ''),
);
const characterWidth = Number(
  workspace?.style.getPropertyValue('--workspace-character-width').replace('px', ''),
);
const darkCharacterRight = Number(
  workspace?.style.getPropertyValue('--workspace-character-right').replace('px', ''),
);
const darkFirstVisiblePixel =
  1920
  - characterWidth
  - darkCharacterRight
  + characterWidth * CHARACTER_VISIBLE_LEFT_RATIO;

expect(darkFirstVisiblePixel).toBeCloseTo(scheduleWidth - 60, 6);
```

After clicking the toggle, capture the light right inset and assert:

```ts
const lightCharacterRight = Number(
  workspace?.style.getPropertyValue('--workspace-character-right').replace('px', ''),
);
const lightFirstVisiblePixel =
  1920
  - characterWidth
  - lightCharacterRight
  + characterWidth * CHARACTER_VISIBLE_LEFT_RATIO;

expect(lightCharacterRight).not.toBe(darkCharacterRight);
expect(lightFirstVisiblePixel).toBeCloseTo(
  scheduleWidth + SCHEDULE_CHARACTER_GAP,
  6,
);
```

Run:

```powershell
npm.cmd test -- src/App.theme.test.tsx
```

Expected: FAIL because `App` still omits the dark artwork's overlap value, so the initial dark placement retains the default gap.

- [ ] **Step 6: Pass the active artwork overlap from `App`**

Update the authenticated `WorkspaceFrame` call only:

```tsx
<WorkspaceFrame
  characterSrc={activeCharacter.src}
  characterAlt={activeCharacter.alt}
  characterVisibleLeftRatio={activeCharacter.visibleLeftRatio}
  characterScheduleOverlap={activeCharacter.scheduleOverlap}
>
```

Do not change the separate login illustration markup; the overlap is a schedule-only desktop concern.

- [ ] **Step 7: Run focused integration tests**

```powershell
npm.cmd test -- src/workspaceScale.test.ts src/characterArtwork.test.ts src/WorkspaceFrame.test.tsx src/App.theme.test.tsx src/App.workspaceScaling.test.tsx
```

Expected: PASS. Dark placement overlaps by 60 CSS pixels; light/default placement retains the 4-pixel gap; schedule/character dimensions, zoom behavior, and mobile structure remain unchanged.

- [ ] **Step 8: Run the full quality gate**

```powershell
npm.cmd test
npm.cmd run build
git diff --check
git status --short --branch
```

Expected: all test files pass, the production build succeeds, and only the intended TypeScript/test files are modified.

Confirm both local sites without restarting or stopping either process:

```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5173/ -TimeoutSec 5 | Select-Object StatusCode
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5174/ -TimeoutSec 5 | Select-Object StatusCode
```

Expected: both return `200`; port 5173 remains untouched and port 5174 serves the feature branch.

- [ ] **Step 9: Commit the dark-only integration**

```powershell
git add -- src/characterArtwork.ts src/characterArtwork.test.ts src/WorkspaceFrame.tsx src/WorkspaceFrame.test.tsx src/App.tsx src/App.theme.test.tsx
git diff --cached --check
git diff --cached --name-only
git commit -m "Overlap dark character with schedule"
```

Do not push, merge, or deploy. Leave `http://127.0.0.1:5174/` running for user confirmation.

---

### Task 3: Review the completed overlap as a whole

**Files:**
- Verify: all files changed by Tasks 1-2
- Modify only if a review criterion fails: the smallest owning source file and its focused regression test

**Interfaces:**
- Consumes: `CharacterArtwork.scheduleOverlap`, `WorkspaceFrameProps.characterScheduleOverlap`, and the sixth geometry argument
- Produces: a reviewed feature branch ready for the user's visual confirmation on port 5174

- [ ] **Step 1: Review the complete branch range**

Inspect the range from the plan's starting commit through Task 2. Confirm:

- only dark authenticated desktop placement uses 60 pixels of overlap;
- the light path still uses the 4-pixel gap;
- the overlap remains 60 CSS pixels at relative zoom 1 and 1.25;
- schedule and character dimensions do not change;
- mobile behavior and CSS are untouched;
- no asset, palette, dependency, data, server, push, merge, or deployment change occurred.

- [ ] **Step 2: Correct any Critical or Important finding through RED-GREEN**

For each valid finding, add a focused failing regression first, run it to observe the intended failure, make the smallest owning change, and rerun the focused and full quality gates. Commit corrections separately as:

```powershell
git commit -m "Polish dark character overlap"
```

- [ ] **Step 3: Report the preview result**

Report `http://127.0.0.1:5174/`, final test/build counts, the unchanged light behavior, the dark 60-pixel overlap, any Browser-backend limitation, and that no push or deployment occurred.
