# Softer Dark Palette and Zhongli Replacement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Smooth the dark theme into the approved espresso/taupe/peach palette and replace its Zhongli illustration with a clean transparent version of `ultimate2.png` aligned to the light character geometry.

**Architecture:** Keep the existing theme model and semantic CSS-token architecture. Extend the existing Sharp preparation CLI with an optional light-reference geometry mode, produce a new transparent `ultimate-dark.png` from the user source through the approved image-generation/chroma-key workflow, and make both themes use the same collision ratio. Only dark token values change; component selectors and light values remain stable.

**Tech Stack:** React 18, TypeScript, Vite, Vitest, Happy DOM, Sharp, built-in `image_gen`, installed `remove_chroma_key.py` helper.

## Global Constraints

- Follow `docs/superpowers/specs/2026-08-08-dark-palette-polish-design.md`.
- Preserve the light theme exactly; do not modify its colors, asset, geometry, layout, data, or behavior.
- Preserve schedule dimensions, responsive breakpoints, Ctrl-zoom behavior, and the `4px` schedule-to-character gap.
- Keep `src/assets/ultimate2.png` unchanged as the user-supplied source.
- Preserve Zhongli's face, expression, hair, glasses, pose, whip, clothing, jewelry, translucent fabric, crop, style, lighting, and character colors.
- Remove only background artifacts; do not invent objects, limbs, text, shadows, reflections, or scenery.
- The final dark asset must be an RGBA PNG on a `2988 × 4608` canvas and fit within the visible alpha bounds of `src/assets/ultimate.png`.
- Use `#2b1c14`, `#5c4940`, `#a78a78`, and `#e9c3a3` as the dark palette family and `#c79b55` as the restrained gold accent.
- Do not push, publish, deploy, run dependency autofixes, or stop the existing `5173` site without explicit user authorization.

---

### Task 1: Add reference-geometry normalization to the character preparation tool

**Files:**
- Create: `scripts/prepare-character.test.ts`
- Modify: `scripts/prepare-character.mjs:1-143`
- Test: `scripts/prepare-character.test.ts`

**Interfaces:**
- Consumes: `node scripts/prepare-character.mjs <input> <output> <metadata> [--reference <reference.png>]`
- Produces: a `2988 × 4608` RGBA PNG and JSON metadata `{ width, height, visibleLeftX, visibleLeftRatio }`
- Preserves: the existing three-positional-argument behavior when `--reference` is omitted
- Reference mode: trims the input to its `alpha >= 16` bounds, contains it inside the reference alpha rectangle, aligns it to the reference rectangle's bottom-right corner, and composites it on the standard transparent canvas

- [ ] **Step 1: Write a failing end-to-end CLI test for reference alignment**

Create `scripts/prepare-character.test.ts` with real synthetic PNGs:

```ts
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';

const temporaryDirectories: string[] = [];

async function visibleBounds(path: string) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width;
  let top = info.height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const alpha = data[(y * info.width + x) * info.channels + 3];
      if (alpha < 16) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }

  return { left, top, right, bottom };
}

describe('prepare-character reference geometry', () => {
  afterEach(() => {
    for (const directory of temporaryDirectories.splice(0)) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('contains and bottom-right aligns input inside reference alpha bounds', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'prepare-character-'));
    temporaryDirectories.push(directory);
    const input = join(directory, 'input.png');
    const reference = join(directory, 'reference.png');
    const output = join(directory, 'output.png');
    const metadata = join(directory, 'metadata.json');

    await sharp({
      create: { width: 120, height: 180, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite([{ input: await sharp({ create: { width: 60, height: 90, channels: 4, background: { r: 80, g: 40, b: 20, alpha: 1 } } }).png().toBuffer(), left: 20, top: 30 }])
      .png()
      .toFile(input);

    await sharp({
      create: { width: 2988, height: 4608, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite([{ input: await sharp({ create: { width: 2589, height: 4551, channels: 4, background: { r: 60, g: 30, b: 20, alpha: 1 } } }).png().toBuffer(), left: 324, top: 57 }])
      .png()
      .toFile(reference);

    execFileSync(process.execPath, [
      resolve('scripts/prepare-character.mjs'),
      input,
      output,
      metadata,
      '--reference',
      reference,
    ]);

    const bounds = await visibleBounds(output);
    const savedMetadata = JSON.parse(readFileSync(metadata, 'utf8'));

    expect(bounds.left).toBe(324);
    expect(bounds.right).toBe(2912);
    expect(bounds.bottom).toBe(4607);
    expect(bounds.top).toBeGreaterThanOrEqual(57);
    expect(savedMetadata.width).toBe(2988);
    expect(savedMetadata.height).toBe(4608);
    expect(savedMetadata.visibleLeftX).toBe(324);
  });
});
```

- [ ] **Step 2: Run the new test and verify RED**

Run:

```powershell
npm.cmd test -- scripts/prepare-character.test.ts
```

Expected: FAIL because the current CLI ignores `--reference` and centers the input on the full canvas instead of matching the reference alpha rectangle.

- [ ] **Step 3: Implement reference argument parsing and alpha-bound helpers**

In `scripts/prepare-character.mjs`, replace positional parsing with:

```js
const argumentsList = process.argv.slice(2);
const [inputArgument, outputArgument, metadataArgument] = argumentsList;
const referenceFlagIndex = argumentsList.indexOf('--reference');
const referenceArgument = referenceFlagIndex >= 0
  ? argumentsList[referenceFlagIndex + 1]
  : undefined;

if (!inputArgument || !outputArgument || !metadataArgument) {
  throw new Error(
    'Usage: npm run prepare:character -- <input.png> <output.png> <metadata.json> [--reference <reference.png>]',
  );
}
if (referenceFlagIndex >= 0 && !referenceArgument) {
  throw new Error('--reference requires a PNG path');
}
```

Add a pure local helper before normalization:

```js
async function readAlphaBounds(path) {
  const { data, info } = await sharp(path)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let left = info.width;
  let top = info.height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const alpha = data[(y * info.width + x) * info.channels + 3];
      if (alpha < alphaThreshold) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }

  if (right < left || bottom < top) {
    throw new Error(`Image has no visible alpha content: ${path}`);
  }

  return {
    left,
    top,
    right,
    bottom,
    width: right - left + 1,
    height: bottom - top + 1,
  };
}
```

- [ ] **Step 4: Implement the two normalization paths**

Keep the current `fit: 'contain'`, centered normalization when no reference is supplied. When it is supplied, use this exact flow:

```js
async function normalizeCharacter() {
  if (!referenceArgument) {
    return sharp(inputPath)
      .ensureAlpha()
      .resize({
        width,
        height,
        fit: 'contain',
        position: 'centre',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer();
  }

  const inputBounds = await readAlphaBounds(inputPath);
  const referenceBounds = await readAlphaBounds(resolve(referenceArgument));
  if (referenceBounds.right >= width || referenceBounds.bottom >= height) {
    throw new Error('Reference alpha bounds exceed the normalized canvas');
  }

  const contained = await sharp(inputPath)
    .ensureAlpha()
    .extract({
      left: inputBounds.left,
      top: inputBounds.top,
      width: inputBounds.width,
      height: inputBounds.height,
    })
    .resize({
      width: referenceBounds.width,
      height: referenceBounds.height,
      fit: 'contain',
      position: 'southeast',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{
      input: contained,
      left: referenceBounds.left,
      top: referenceBounds.top,
    }])
    .png()
    .toBuffer();
}

const normalizedPng = await normalizeCharacter();
```

Retain the existing full-RGB edge reconstruction, transparent RGB cleanup, metadata scan, corner validation, and output writes after this step.

- [ ] **Step 5: Run focused and existing asset tests**

Run:

```powershell
npm.cmd test -- scripts/prepare-character.test.ts src/characterArtwork.test.ts
```

Expected: PASS. The synthetic output is aligned to the reference bounds, and the current production asset remains valid.

- [ ] **Step 6: Commit the preparation tool**

```powershell
git add -- scripts/prepare-character.mjs scripts/prepare-character.test.ts
git commit -m "Align character assets to reference geometry"
```

---

### Task 2: Extract, normalize, and activate `ultimate2` for the dark theme

**Files:**
- Add: `src/assets/ultimate2.png`
- Replace: `src/assets/ultimate-dark.png`
- Modify: `src/assets/ultimate-dark.meta.json`
- Modify: `src/characterArtwork.ts:1-24`
- Modify: `src/characterArtwork.test.ts:1-57`
- Test: `src/characterArtwork.test.ts`

**Interfaces:**
- Consumes: reference-aware `scripts/prepare-character.mjs`, `src/assets/ultimate.png`, `CHARACTER_VISIBLE_LEFT_RATIO`
- Produces: cleaned `src/assets/ultimate-dark.png` and metadata aligned within one pixel of the light visible-left ratio
- `CHARACTER_ARTWORK.dark.visibleLeftRatio`: exactly `CHARACTER_VISIBLE_LEFT_RATIO`
- Preserves: `ultimate2.png` byte-for-byte as the unedited source

- [ ] **Step 1: Strengthen asset and configuration tests before replacing the PNG**

In `src/characterArtwork.test.ts`, import `CHARACTER_VISIBLE_LEFT_RATIO` and extend the geometry test:

```ts
import { CHARACTER_VISIBLE_LEFT_RATIO } from './workspaceScale';

expect(CHARACTER_ARTWORK.dark.visibleLeftRatio).toBe(CHARACTER_VISIBLE_LEFT_RATIO);
expect(Math.abs(
  darkMetadata.visibleLeftRatio - CHARACTER_VISIBLE_LEFT_RATIO,
)).toBeLessThanOrEqual(1 / darkMetadata.width);
```

Add a complete alpha-canvas test:

```ts
it('uses the light canvas and contains no opaque background corners', async () => {
  const { data, info } = await sharp(
    resolve(process.cwd(), 'src/assets/ultimate-dark.png'),
  )
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  expect(info.width).toBe(2988);
  expect(info.height).toBe(4608);
  expect(info.channels).toBe(4);

  const cornerOffsets = [
    0,
    info.width - 1,
    (info.height - 1) * info.width,
    info.height * info.width - 1,
  ].map((pixel) => pixel * info.channels + 3);

  for (const offset of cornerOffsets) {
    expect(data[offset]).toBeLessThan(16);
  }
});
```

Retain the independent blue-key and capped-olive contamination detector.

- [ ] **Step 2: Run the focused test and verify RED**

```powershell
npm.cmd test -- src/characterArtwork.test.ts
```

Expected: FAIL because the current dark ratio comes from metadata near `0.0281` rather than the light geometry ratio `323 / 2988`.

- [ ] **Step 3: Create a clean flat-key edit with the built-in image tool**

Before editing, inspect `src/assets/ultimate2.png` with `view_image`. Use built-in `image_gen` edit mode with the local file as the edit target and this complete prompt:

```text
Use case: background-extraction
Asset type: transparent website character illustration source
Input image: ultimate2.png is the sole edit target
Primary request: Replace every existing transparent, white, striped, smeared, geometric, or residual background area with one perfectly flat solid #0000ff chroma-key field.
Subject: Preserve Zhongli exactly as drawn, including his face, expression, hair, glasses, pose, whip, hands, clothing, jewelry, translucent fabric, crop, proportions, illustration style, lighting, and all original character colors.
Composition: Keep the subject at exactly the same scale and pixel placement as the input. Keep the entire whip and every visible fabric edge.
Constraints: Change only the background. The #0000ff field must be completely uniform with no shadows, gradients, texture, reflections, floor, glow, or lighting variation. Do not use #0000ff on the subject. No cast shadow, contact shadow, text, logo, or watermark.
Avoid: altered anatomy, altered face, new body parts, repaired or extended crop, missing whip, missing hair strands, simplified jewelry, opaque haze, halo, background fragments.
```

Copy the selected generated key image to `tmp/imagegen/ultimate2-blue.png`. Do not overwrite `src/assets/ultimate2.png`.

- [ ] **Step 4: Remove the flat key and validate the intermediate alpha**

Run the installed helper:

```powershell
python "C:\Users\User\.codex\skills\.system\imagegen\scripts\remove_chroma_key.py" --input "tmp/imagegen/ultimate2-blue.png" --out "tmp/imagegen/ultimate2-cutout.png" --auto-key border --soft-matte --transparent-threshold 12 --opaque-threshold 220 --despill
```

Inspect `tmp/imagegen/ultimate2-cutout.png` with `view_image` on transparency and on a `#2b1c14` background. Validate face, whip, hair, fabric, transparent corners, no blue fringe, and no background islands. If only a one-pixel fringe remains, rerun once with `--edge-contract 1`. If hair, whip, or translucent fabric cannot be preserved, stop and ask the user before any CLI/native-transparency fallback.

- [ ] **Step 5: Normalize the cutout to the light reference geometry**

```powershell
npm.cmd run prepare:character -- tmp/imagegen/ultimate2-cutout.png src/assets/ultimate-dark.png src/assets/ultimate-dark.meta.json --reference src/assets/ultimate.png
```

Expected metadata:

- `width: 2988`
- `height: 4608`
- `visibleLeftX` within one pixel of `323`
- `visibleLeftRatio` within `1 / 2988` of `CHARACTER_VISIBLE_LEFT_RATIO`

- [ ] **Step 6: Use the common light geometry ratio for both themes**

In `src/characterArtwork.ts`, remove the metadata import and change the dark entry to:

```ts
dark: {
  src: darkZhongli,
  alt: 'Чжун Ли',
  visibleLeftRatio: CHARACTER_VISIBLE_LEFT_RATIO,
},
```

- [ ] **Step 7: Run focused asset and geometry tests**

```powershell
npm.cmd test -- src/characterArtwork.test.ts src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx src/App.theme.test.tsx src/App.workspaceScaling.test.tsx
```

Expected: PASS. Light and dark use separate sources but identical positioning ratios; schedule scale and character dimensions remain unchanged.

- [ ] **Step 8: Commit the replacement illustration**

```powershell
git add -- src/assets/ultimate2.png src/assets/ultimate-dark.png src/assets/ultimate-dark.meta.json src/characterArtwork.ts src/characterArtwork.test.ts
git commit -m "Replace dark Zhongli portrait"
```

---

### Task 3: Apply the approved role-based dark palette

**Files:**
- Modify: `src/themeStyles.test.ts:1-47`
- Modify: `src/styles.css:102-221`
- Test: `src/themeStyles.test.ts`

**Interfaces:**
- Consumes: the existing semantic token names and `data-theme='dark'`
- Produces: the approved softer dark token values
- Preserves: the complete default `:root` light token block and every selector outside the dark override

- [ ] **Step 1: Add failing palette-contract assertions**

In `src/themeStyles.test.ts`, add helpers and a focused test:

```ts
const lightBlock = styles.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
const darkBlock = styles.match(/:root\[data-theme=['"]dark['"]\]\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';

it('uses the approved softer role-based dark palette without changing light anchors', () => {
  expect(lightBlock).toContain('--text-primary: #241914;');
  expect(lightBlock).toContain('--calendar-art-filter: none;');

  expect(darkBlock).toContain('#2b1c14');
  expect(darkBlock).toContain('#5c4940');
  expect(darkBlock).toContain('167, 138, 120');
  expect(darkBlock).toContain('#e9c3a3');
  expect(darkBlock).toContain('#c79b55');
  expect(darkBlock).not.toContain('#120c09');
  expect(darkBlock).not.toContain('18, 12, 9');
});
```

- [ ] **Step 2: Run the stylesheet test and verify RED**

```powershell
npm.cmd test -- src/themeStyles.test.ts
```

Expected: FAIL because the current dark override still uses `#120c09`, `rgba(18, 12, 9, ...)`, `#d7a958`, and the old surface hierarchy.

- [ ] **Step 3: Replace only the dark token override**

Replace `:root[data-theme='dark']` in `src/styles.css` with this exact block; do not edit the default `:root` or component selectors:

```css
:root[data-theme='dark'] {
  color-scheme: dark;
  --page-background: linear-gradient(rgba(43, 28, 20, 0.93), rgba(43, 28, 20, 0.93)), repeating-linear-gradient(135deg, rgba(199, 155, 85, 0.06) 0 1px, transparent 1px 28px), #2b1c14;
  --page-overlay: linear-gradient(90deg, rgba(92, 73, 64, 0.24), transparent 20%, transparent 80%, rgba(92, 73, 64, 0.28)), linear-gradient(180deg, rgba(167, 138, 120, 0.12), transparent 240px);
  --surface-panel: linear-gradient(130deg, rgba(92, 73, 64, 0.96), rgba(58, 43, 36, 0.97)), repeating-linear-gradient(90deg, rgba(199, 155, 85, 0.05) 0 1px, transparent 1px 34px);
  --surface-login: linear-gradient(130deg, rgba(92, 73, 64, 0.97), rgba(58, 43, 36, 0.98)), repeating-linear-gradient(90deg, rgba(199, 155, 85, 0.05) 0 1px, transparent 1px 34px);
  --surface-panel-strong: linear-gradient(rgba(82, 63, 54, 0.98), rgba(62, 45, 38, 0.98)), repeating-linear-gradient(135deg, rgba(199, 155, 85, 0.05) 0 1px, transparent 1px 24px);
  --surface-toolbar: rgba(76, 56, 48, 0.94);
  --surface-control: rgba(92, 73, 64, 0.94);
  --surface-control-hover: #715b50;
  --surface-field: rgba(167, 138, 120, 0.18);
  --surface-disabled: rgba(92, 73, 64, 0.58);
  --surface-subtle: rgba(167, 138, 120, 0.16);
  --surface-group: rgba(167, 138, 120, 0.12);
  --surface-segmented: rgba(43, 28, 20, 0.38);
  --surface-student-input: rgba(43, 28, 20, 0.52);
  --surface-item: rgba(92, 73, 64, 0.76);
  --text-primary: #f1d8c2;
  --text-heading: #f3ddca;
  --text-secondary: #d8b9a2;
  --text-muted: #c5a792;
  --text-disabled: #aa9081;
  --text-accent: #c79b55;
  --accent-muted: #c79b55;
  --text-on-accent: #2b1c14;
  --border-default: rgba(167, 138, 120, 0.62);
  --border-disabled: rgba(167, 138, 120, 0.38);
  --border-panel: rgba(167, 138, 120, 0.54);
  --border-soft: rgba(167, 138, 120, 0.4);
  --border-softer: rgba(167, 138, 120, 0.3);
  --border-input-subtle: rgba(167, 138, 120, 0.46);
  --border-item: rgba(167, 138, 120, 0.34);
  --border-empty: rgba(167, 138, 120, 0.48);
  --border-strong: rgba(199, 155, 85, 0.68);
  --border-accent: #c79b55;
  --focus-ring: rgba(217, 179, 109, 0.34);
  --shadow-panel: 0 18px 45px rgba(27, 15, 11, 0.28);
  --shadow-inset: inset 0 1px 0 rgba(233, 195, 163, 0.1);
  --shadow-control-inset: inset 0 1px 0 rgba(233, 195, 163, 0.12);
  --shadow-card: 0 12px 24px rgba(27, 15, 11, 0.26);
  --shadow-accent: 0 8px 16px rgba(27, 15, 11, 0.22);
  --shadow-character: drop-shadow(0 20px 24px rgba(27, 15, 11, 0.42));
  --accent-background: linear-gradient(180deg, #c79b55, #9a6e3d);
  --danger-text: #df9c87;
  --danger-border: rgba(223, 156, 135, 0.5);
  --danger-background: rgba(121, 65, 52, 0.24);
  --error-border: rgba(223, 156, 135, 0.5);
  --error-background: rgba(121, 65, 52, 0.24);
  --error-text: #df9c87;
  --status-background: #5c4940;
  --status-text: #e9c3a3;
  --storage-border: rgba(199, 155, 85, 0.56);
  --storage-background: linear-gradient(180deg, rgba(113, 91, 80, 0.92), rgba(76, 56, 48, 0.94)), #5c4940;
  --storage-text: #ead0b8;
  --storage-online-border: rgba(199, 155, 85, 0.7);
  --storage-online-background: linear-gradient(180deg, rgba(122, 96, 74, 0.94), rgba(82, 63, 54, 0.96)), #5c4940;
  --storage-online-text: #e9c3a3;
  --calendar-background: linear-gradient(rgba(43, 28, 20, 0.78), rgba(43, 28, 20, 0.78)), #382820;
  --calendar-art-horizontal: linear-gradient(90deg, rgba(43, 28, 20, 0.52) 0%, rgba(92, 73, 64, 0.42) 58%, rgba(43, 28, 20, 0.62) 100%);
  --calendar-art-vertical: linear-gradient(180deg, rgba(167, 138, 120, 0.2), rgba(43, 28, 20, 0.5) 48%, rgba(43, 28, 20, 0.68));
  --calendar-art-radial: radial-gradient(circle at 18% 0%, rgba(199, 155, 85, 0.12), transparent 36%);
  --calendar-art-base: linear-gradient(180deg, #5c4940 0%, #46342c 48%, #2b1c14 100%);
  --calendar-art-opacity: 0.68;
  --calendar-art-filter: sepia(0.24) saturate(0.66) brightness(0.68) contrast(1.04);
  --calendar-header: linear-gradient(180deg, #2b1c14, #49352d), #2b1c14;
  --calendar-header-border: rgba(199, 155, 85, 0.46);
  --calendar-time-border: rgba(167, 138, 120, 0.42);
  --calendar-day-border: rgba(199, 155, 85, 0.28);
  --calendar-row-border: rgba(167, 138, 120, 0.4);
  --calendar-time-text: #c79b55;
  --calendar-time-heading: #e0b875;
  --calendar-day-text: #f1d8c2;
  --calendar-day-date: #d4aa68;
  --calendar-grid: rgba(167, 138, 120, 0.38);
  --calendar-slot: rgba(92, 73, 64, 0.28);
  --calendar-slot-hover: rgba(199, 155, 85, 0.14);
  --lesson-english-background: linear-gradient(180deg, #71584b, #4b372f);
  --lesson-english-border: rgba(199, 155, 85, 0.64);
  --lesson-english-accent: #b88d5b;
  --lesson-physics-background: linear-gradient(180deg, #716044, #4b402f);
  --lesson-physics-border: rgba(199, 155, 85, 0.68);
  --lesson-physics-accent: #c79b55;
  --lesson-card-background: #5c4940;
  --lesson-card-label: #e3bd9d;
  --lesson-card-text: #f3ddca;
  --lesson-card-secondary: #d8b9a2;
  --lesson-card-price: #e0b875;
  --lesson-english-label: #e0bea4;
  --segmented-label: #d8b9a2;
  --link-text: #d4aa68;
  --link-hover: #e0b875;
  --modal-backdrop: rgba(43, 28, 20, 0.72);
}
```

- [ ] **Step 4: Run focused theme and integration tests**

```powershell
npm.cmd test -- src/themeStyles.test.ts src/App.theme.test.tsx src/App.price.test.tsx src/App.lessonEditing.test.tsx
```

Expected: PASS. The dark block contains all approved role colors and no previous near-black base; existing interaction and accessibility tests remain green.

- [ ] **Step 5: Commit the palette update**

```powershell
git add -- src/styles.css src/themeStyles.test.ts
git commit -m "Soften dark theme palette"
```

---

### Task 4: Run full quality and visual verification

**Files:**
- Verify: all files changed by Tasks 1-3
- Modify only if a criterion fails: the smallest owning source file and its focused regression test

**Interfaces:**
- Consumes: the final asset, shared positioning ratio, and softer dark tokens
- Produces: a clean locally reviewed `main` with the existing `5173` development site left running

- [ ] **Step 1: Run the complete automated gate**

```powershell
npm.cmd test
npm.cmd run build
git diff --check HEAD~3..HEAD
git status --short --branch
```

Expected: all Vitest files pass, the production build succeeds, no whitespace errors exist, and the only uncommitted paths are intentional image-generation intermediates under ignored `tmp/` if they have not yet been cleaned.

- [ ] **Step 2: Validate the final asset numerically and visually**

Confirm with Sharp or the existing tests:

- final canvas is `2988 × 4608` RGBA;
- all four corners have alpha `< 16`;
- visible-left ratio differs from `323 / 2988` by no more than `1 / 2988`;
- no systematic blue or olive edge contamination is present;
- subject detail remains intact and no opaque background islands are visible on `#2b1c14`.

Inspect `src/assets/ultimate-dark.png` using `view_image` at original detail. Compare the face, whip, hair, jewelry, fabric, crop, and colors to `src/assets/ultimate2.png`.

- [ ] **Step 3: Inspect both themes on the existing local site**

Check `http://127.0.0.1:5173/`. If it does not return `200`, start it hidden with strict port `5173`; do not stop a healthy existing process.

Verify in light and dark:

- light colors and `ultimate.png` remain unchanged;
- dark uses the softer four-role hierarchy with restrained gold;
- panels, fields, cards, modals, hover, focus, disabled, error, and segmented states remain readable;
- the new portrait has no background rectangle, stripe, blue fringe, missing whip, lost hair, or distorted fabric;
- the portrait has the same apparent box size and right/bottom anchor as light;
- the first visible character pixel stays `4px` after the schedule, including Sunday;
- Ctrl `+` / `-` still scales the schedule while preserving apparent character dimensions;
- mobile layout at `900px` and `760px` keeps existing character and schedule rules.

If the in-app browser backend is unavailable, record the limitation and leave the `5173` site running for the user's visual confirmation.

- [ ] **Step 4: Correct only verified failures through RED-GREEN**

For every failure, first add a focused regression assertion to the owning test, run it to observe the expected failure, make the smallest source/asset change, and rerun the focused and full gates. Do not compensate for portrait overlap by shrinking the schedule or character; correct only reference normalization or alpha geometry.

- [ ] **Step 5: Commit any verification correction**

Only if Step 4 changed tracked files:

```powershell
git add -- scripts/prepare-character.mjs scripts/prepare-character.test.ts src/assets/ultimate-dark.png src/assets/ultimate-dark.meta.json src/characterArtwork.ts src/characterArtwork.test.ts src/styles.css src/themeStyles.test.ts
git diff --cached --name-only
git commit -m "Polish softer dark theme verification"
```

Expected: staged files belong only to the failed criterion. Do not commit `tmp/imagegen/` intermediates.

- [ ] **Step 6: Report the local result**

Report `http://127.0.0.1:5173/`, final test/build counts, the final asset path, the built-in image-edit prompt, any browser limitation, and that no push/deployment occurred.
