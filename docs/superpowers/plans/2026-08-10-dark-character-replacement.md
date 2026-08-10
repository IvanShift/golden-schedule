# Dark Character Replacement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dark-theme Zhongli with the user-provided transparent artwork, align it to the light character geometry without distortion, and remove its schedule overlap.

**Architecture:** Keep the existing theme and workspace layout model. Normalize the provided source through the existing Sharp preparation CLI against `ultimate.png`, then switch the dark artwork configuration from a 60 CSS-pixel overlap to the shared zero-overlap placement used by the light theme.

**Tech Stack:** React 18, TypeScript, Sharp, Vitest, happy-dom, Vite

## Global Constraints

- Replace the character image only in the dark theme, including its login screen and authenticated schedule.
- Preserve the provided artwork's aspect ratio; do not stretch or crop visible pixels.
- Normalize the dark output to a `2988 × 4608` RGBA canvas using `src/assets/ultimate.png` as the geometry reference.
- Keep the prepared figure inside the light asset's visible alpha bounds, align its bottom edge, and align its meaningful visible-left position within one pixel.
- Human decision (2026-08-10): allow the prepared figure's top alpha edge to differ from the light reference by up to two pixels; preserve the one-pixel meaningful visible-left tolerance and exact bottom alignment.
- Set `CHARACTER_ARTWORK.dark.scheduleOverlap` to exactly `0`.
- Preserve the light asset, character-frame dimensions, schedule dimensions, Ctrl-zoom behavior, and mobile rules.
- Do not change the dark palette or retouch the user-provided image.
- Do not publish to GitHub as part of this implementation.

---

### Task 1: Normalize and install the replacement dark character

**Files:**
- Create: `src/assets/zhongli_transparent_cropped.png` from the user-provided source already present in the primary checkout
- Replace: `src/assets/ultimate-dark.png`
- Modify: `src/assets/ultimate-dark.meta.json`
- Modify: `src/characterArtwork.ts:20-25`
- Modify: `src/characterArtwork.test.ts`
- Modify: `src/App.theme.test.tsx:128-181`
- Test: `src/characterArtwork.test.ts`
- Test: `src/App.theme.test.tsx`

**Interfaces:**
- Consumes: `node scripts/prepare-character.mjs <input.png> <output.png> <metadata.json> --reference <reference.png>`.
- Consumes: `CHARACTER_ARTWORK.dark.scheduleOverlap` and the existing `WorkspaceFrame` geometry path.
- Produces: a normalized `src/assets/ultimate-dark.png`, matching metadata, and dark-theme placement with the same zero-overlap gap as the light theme.
- Preserves: `CHARACTER_ARTWORK.dark.visibleLeftRatio === CHARACTER_VISIBLE_LEFT_RATIO`.

- [ ] **Step 1: Add the alpha-bounds test helper**

Add this helper above the `describe` block in `src/characterArtwork.test.ts`:

```ts
type AlphaBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

async function readAlphaBounds(fileName: string): Promise<AlphaBounds> {
  const { data, info } = await sharp(resolve(process.cwd(), fileName))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const bounds: AlphaBounds = {
    left: info.width,
    top: info.height,
    right: -1,
    bottom: -1,
  };

  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const alpha = data[(y * info.width + x) * info.channels + 3];
      if (alpha < 16) continue;
      bounds.left = Math.min(bounds.left, x);
      bounds.top = Math.min(bounds.top, y);
      bounds.right = Math.max(bounds.right, x);
      bounds.bottom = Math.max(bounds.bottom, y);
    }
  }

  if (bounds.right < bounds.left || bounds.bottom < bounds.top) {
    throw new Error(`No visible alpha content in ${fileName}`);
  }

  return bounds;
}
```

- [ ] **Step 2: Write the failing asset and placement assertions**

In the first `src/characterArtwork.test.ts` test, replace the dark overlap assertion with:

```ts
expect(CHARACTER_ARTWORK.dark.scheduleOverlap).toBe(0);
```

Add this test to the same suite:

```ts
it('fits the replacement inside the light alpha bounds from top to bottom', async () => {
  const [lightBounds, darkBounds] = await Promise.all([
    readAlphaBounds('src/assets/ultimate.png'),
    readAlphaBounds('src/assets/ultimate-dark.png'),
  ]);

  expect(darkBounds.left).toBeGreaterThanOrEqual(lightBounds.left);
  expect(darkBounds.right).toBeLessThanOrEqual(lightBounds.right);
  expect(darkBounds.top).toBeGreaterThanOrEqual(lightBounds.top);
  expect(darkBounds.bottom).toBeLessThanOrEqual(lightBounds.bottom);
  expect(Math.abs(darkBounds.top - lightBounds.top)).toBeLessThanOrEqual(2);
  expect(darkBounds.bottom).toBe(lightBounds.bottom);
});
```

In `src/App.theme.test.tsx`, replace the dark desktop placement assertion:

```ts
expect(darkFirstVisiblePixel).toBeCloseTo(
  scheduleWidth + SCHEDULE_CHARACTER_GAP,
  6,
);
```

After switching to the light theme, replace the right-inset inequality with:

```ts
expect(lightCharacterRight).toBe(darkCharacterRight);
```

- [ ] **Step 3: Run focused tests and verify RED**

Run:

```powershell
npm.cmd test -- src/characterArtwork.test.ts src/App.theme.test.tsx
```

Expected: FAIL because the current dark configuration still has `scheduleOverlap: 60`, the current dark asset begins hundreds of pixels below the light alpha top, and the dark first visible pixel still sits 60 CSS pixels inside the schedule.

- [ ] **Step 4: Normalize the provided source against the light reference**

Run:

```powershell
npm.cmd run prepare:character -- src/assets/zhongli_transparent_cropped.png src/assets/ultimate-dark.png src/assets/ultimate-dark.meta.json --reference src/assets/ultimate.png
```

Expected JSON:

```json
{
  "width": 2988,
  "height": 4608,
  "visibleLeftX": 324,
  "visibleLeftRatio": 0.10843373493975904
}
```

- [ ] **Step 5: Remove the dark-theme schedule overlap**

Change only the dark entry in `src/characterArtwork.ts`:

```ts
dark: {
  src: darkZhongli,
  alt: 'Чжун Ли',
  visibleLeftRatio: CHARACTER_VISIBLE_LEFT_RATIO,
  scheduleOverlap: 0,
},
```

- [ ] **Step 6: Run focused tests and verify GREEN**

Run:

```powershell
npm.cmd test -- src/characterArtwork.test.ts src/App.theme.test.tsx
```

Expected: PASS. The asset tests prove the normalized canvas, transparent corners, reference containment, top/bottom alignment, collision ratio, and clean edge colors; the app test proves equal light/dark no-overlap placement.

- [ ] **Step 7: Inspect the generated asset**

Open `src/assets/ultimate-dark.png` with `view_image` at original detail and compare it with:

- `src/assets/zhongli_transparent_cropped.png` for face, book, clothing, colors, and complete visible crop;
- `src/assets/ultimate.png` for apparent height, bottom anchoring, and left-edge placement.

Accept only if the generated asset preserves the source artwork without stretching, keeps all visible pixels, and has a transparent canvas.

- [ ] **Step 8: Run all geometry and theme regressions**

Run:

```powershell
npm.cmd test -- src/characterArtwork.test.ts src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx src/App.theme.test.tsx src/App.workspaceScaling.test.tsx
```

Expected: PASS. Generic controlled-overlap support remains available, while the actual dark artwork configuration uses the light-equivalent zero-overlap path.

- [ ] **Step 9: Run full verification**

Run:

```powershell
npm.cmd test
npm.cmd run build
git diff --check
git status --short
```

Expected: all Vitest tests pass, the production build exits with code `0`, the diff contains no whitespace errors, and only the planned source, prepared asset, metadata, configuration, tests, and plan are changed.

- [ ] **Step 10: Commit the implementation**

```powershell
git add -- docs/superpowers/plans/2026-08-10-dark-character-replacement.md src/assets/zhongli_transparent_cropped.png src/assets/ultimate-dark.png src/assets/ultimate-dark.meta.json src/characterArtwork.ts src/characterArtwork.test.ts src/App.theme.test.tsx
git commit -m "Replace dark character artwork"
```
