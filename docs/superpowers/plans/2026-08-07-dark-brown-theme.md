# Dark Brown Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a persistent manual dark theme with a warm brown-and-gold interface and a separately processed Zhongli portrait, while leaving the current light theme, schedule geometry, browser-zoom behavior, and application data unchanged.

**Architecture:** A small `theme.ts` module owns the `light | dark` model, safe browser-storage access, and the root `data-theme` attribute. `App` owns the active theme, a focused `ThemeToggle` renders in login and authenticated views, semantic CSS variables provide both palettes, and a per-asset character configuration supplies the visible-left alpha ratio to the existing workspace calculation without changing schedule dimensions.

**Tech Stack:** React 18, TypeScript, Vite 6, Vitest 3, happy-dom, lucide-react, CSS custom properties, imagegen, Sharp (development-only asset preparation)

## Global Constraints

- Default to `light` when the browser has no valid stored preference; do not read or follow `prefers-color-scheme`.
- Persist only `light` or `dark` under the exact browser-storage key `golden-schedule-theme`.
- Keep the current light theme and `src/assets/ultimate.png` visually unchanged.
- Use a separate transparent `src/assets/ultimate-dark.png` only in the dark theme, on both login and authenticated screens.
- Normalize the dark asset to exactly `2988 × 4608` without distorting, cropping, or redrawing the supplied character.
- Preserve the new character's complete meaningful silhouette, including whip, book, hair, clothing, translucent fabric, and gold details; remove the pale background and isolated background sparkles.
- Keep character width, height, bottom alignment, responsive caps, drop shadow, and Ctrl-zoom inverse correction unchanged.
- Keep schedule width, scale, content, controls, interactions, and the existing `4px` visible character gap unchanged.
- The first meaningful visible pixel of either character must remain after the schedule edge; the dark portrait must never cover Sunday.
- Preserve login, authentication, lesson/student/pricing data, Supabase behavior, modal portals, responsive breakpoints, and mobile layout.
- Keep the existing local site at `http://127.0.0.1:5173/` running throughout implementation and verification.
- Do not push or deploy unless the user separately authorizes it.

---

### Task 1: Add the theme model, safe persistence, and startup application

**Files:**
- Create: `src/theme.ts`
- Create: `src/theme.test.ts`
- Modify: `src/main.tsx`
- Modify: `src/App.tsx:1-190`

**Interfaces:**
- Produces: `export type Theme = 'light' | 'dark'`
- Produces: `DEFAULT_THEME`, `THEME_STORAGE_KEY`, `readStoredTheme()`, `persistTheme()`, `applyTheme()`, and `getNextTheme()`
- Produces: `AppProps.initialTheme?: Theme`
- Preserves: `<App />` as a valid test render, defaulting to `light`

- [ ] **Step 1: Write failing unit tests for the theme contract**

Create `src/theme.test.ts`:

```ts
// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyTheme,
  DEFAULT_THEME,
  getNextTheme,
  persistTheme,
  readStoredTheme,
  THEME_STORAGE_KEY,
} from './theme';

describe('theme preference', () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
    document.documentElement.style.colorScheme = '';
  });

  it('uses light for missing or invalid values and restores valid values', () => {
    expect(readStoredTheme({ getItem: () => null })).toBe(DEFAULT_THEME);
    expect(readStoredTheme({ getItem: () => 'sepia' })).toBe(DEFAULT_THEME);
    expect(readStoredTheme({ getItem: () => 'dark' })).toBe('dark');
    expect(readStoredTheme({ getItem: () => 'light' })).toBe('light');
  });

  it('falls back to light when browser storage cannot be read', () => {
    expect(readStoredTheme({ getItem: () => { throw new Error('blocked'); } })).toBe('light');
  });

  it('applies the root attribute and persists the exact key', () => {
    const setItem = vi.fn();

    applyTheme('dark', document.documentElement);
    persistTheme('dark', { setItem });

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'dark');
    expect(getNextTheme('dark')).toBe('light');
    expect(getNextTheme('light')).toBe('dark');
  });

  it('does not throw when browser storage cannot be written', () => {
    expect(() => persistTheme('dark', {
      setItem: () => { throw new Error('blocked'); },
    })).not.toThrow();
  });
});
```

- [ ] **Step 2: Run the unit test and verify RED**

```powershell
npm.cmd test -- src/theme.test.ts
```

Expected: FAIL because `src/theme.ts` does not exist.

- [ ] **Step 3: Implement the minimal theme module**

Create `src/theme.ts`:

```ts
export type Theme = 'light' | 'dark';

export const DEFAULT_THEME: Theme = 'light';
export const THEME_STORAGE_KEY = 'golden-schedule-theme';

type ThemeReader = Pick<Storage, 'getItem'>;
type ThemeWriter = Pick<Storage, 'setItem'>;

function getBrowserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark';
}

export function readStoredTheme(storage: ThemeReader | undefined = getBrowserStorage()): Theme {
  try {
    const value = storage?.getItem(THEME_STORAGE_KEY);
    return isTheme(value) ? value : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function persistTheme(
  theme: Theme,
  storage: ThemeWriter | undefined = getBrowserStorage(),
): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Theme selection remains usable for the current session.
  }
}

export function applyTheme(
  theme: Theme,
  root: HTMLElement = document.documentElement,
): void {
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export function getNextTheme(theme: Theme): Theme {
  return theme === 'light' ? 'dark' : 'light';
}
```

- [ ] **Step 4: Apply the saved preference before React renders**

In `src/main.tsx`, initialize once before `createRoot` and pass the same value to `App`:

```tsx
import { applyTheme, readStoredTheme } from './theme';

const initialTheme = readStoredTheme();
applyTheme(initialTheme);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App initialTheme={initialTheme} />
  </React.StrictMode>,
);
```

In `src/App.tsx`, add the imports and optional prop:

```tsx
import {
  applyTheme,
  DEFAULT_THEME,
  persistTheme,
  type Theme,
} from './theme';

export type AppProps = {
  initialTheme?: Theme;
};

export function App({ initialTheme = DEFAULT_THEME }: AppProps) {
  const [theme, setTheme] = useState<Theme>(initialTheme);
```

After the state declarations, synchronize root presentation and persistence:

```tsx
useEffect(() => {
  applyTheme(theme);
  persistTheme(theme);
}, [theme]);
```

Keep `setTheme` for the Task 3 toggle; do not add a temporary control.

- [ ] **Step 5: Verify the focused and complete suites**

```powershell
npm.cmd test -- src/theme.test.ts
npm.cmd test
npm.cmd run build
git diff --check
```

Expected: the four new theme tests pass, all existing tests remain green, and the production build succeeds. TypeScript must accept both `<App />` in existing tests and `<App initialTheme={initialTheme} />` in `main.tsx`.

- [ ] **Step 6: Commit the theme foundation**

```powershell
git add -- src/theme.ts src/theme.test.ts src/main.tsx src/App.tsx
git commit -m "Add persistent theme foundation"
```

---

### Task 2: Prepare the dark portrait and make collision positioning asset-aware

**Required skill:** Use `imagegen` for the background-removal edit before running deterministic canvas normalization.

**Files:**
- Create: `scripts/prepare-character.mjs`
- Create: `src/assets/ultimate-dark.png`
- Create: `src/assets/ultimate-dark.meta.json`
- Create: `src/characterArtwork.ts`
- Create: `src/characterArtwork.test.ts`
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `src/workspaceScale.ts:1-120`
- Modify: `src/workspaceScale.test.ts:1-155`
- Modify: `src/WorkspaceFrame.tsx:20-105`
- Modify: `src/WorkspaceFrame.test.tsx:35-135`

**Interfaces:**
- Consumes: `Theme` from `src/theme.ts`
- Produces: `CHARACTER_ARTWORK: Record<Theme, CharacterArtwork>`
- Produces: `CharacterArtwork = { src: string; alt: string; visibleLeftRatio: number }`
- Produces: `WorkspaceFrameProps.characterVisibleLeftRatio?: number`
- Extends: `calculateZoomAwareWorkspaceLayout(width, height, currentPixelRatio, initialPixelRatio, characterVisibleLeftRatio?)`
- Preserves: existing four-argument calls and the current light ratio as the default

- [ ] **Step 1: Add RED tests for per-theme artwork and per-asset positioning**

Create `src/characterArtwork.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import darkMetadata from './assets/ultimate-dark.meta.json';
import { CHARACTER_ARTWORK } from './characterArtwork';

describe('character artwork configuration', () => {
  it('keeps separate light and dark assets', () => {
    expect(CHARACTER_ARTWORK.light.src).toContain('ultimate.png');
    expect(CHARACTER_ARTWORK.dark.src).toContain('ultimate-dark.png');
    expect(CHARACTER_ARTWORK.light.src).not.toBe(CHARACTER_ARTWORK.dark.src);
  });

  it('uses normalized dark asset metadata for collision positioning', () => {
    expect(darkMetadata.width).toBe(2988);
    expect(darkMetadata.height).toBe(4608);
    expect(darkMetadata.visibleLeftX).toBeGreaterThanOrEqual(0);
    expect(darkMetadata.visibleLeftRatio).toBeCloseTo(
      darkMetadata.visibleLeftX / darkMetadata.width,
      12,
    );
    expect(CHARACTER_ARTWORK.dark.visibleLeftRatio).toBe(darkMetadata.visibleLeftRatio);
  });
});
```

In `src/workspaceScale.test.ts`, add a test under `zoom-aware desktop workspace layout`:

```ts
it('changes only character positioning for a different visible-left ratio', () => {
  const darkVisibleLeftRatio = 0.03;
  const lightLayout = calculateZoomAwareWorkspaceLayout(1536, 864, 1.25, 1);
  const darkLayout = calculateZoomAwareWorkspaceLayout(
    1536,
    864,
    1.25,
    1,
    darkVisibleLeftRatio,
  );
  const firstDarkPixel =
    1536
    - darkLayout.characterWidth
    - darkLayout.characterRightInset
    + darkLayout.characterWidth * darkVisibleLeftRatio;

  expect(darkLayout.scheduleScale).toBe(lightLayout.scheduleScale);
  expect(darkLayout.scheduleWidth).toBe(lightLayout.scheduleWidth);
  expect(darkLayout.characterWidth).toBe(lightLayout.characterWidth);
  expect(darkLayout.characterHeight).toBe(lightLayout.characterHeight);
  expect(darkLayout.characterRightInset).not.toBe(lightLayout.characterRightInset);
  expect(firstDarkPixel).toBeCloseTo(
    darkLayout.scheduleViewportWidth + SCHEDULE_CHARACTER_GAP / darkLayout.relativeZoom,
    6,
  );
});
```

In `src/WorkspaceFrame.test.tsx`, let `renderFrame` accept a ratio and add a component assertion:

```tsx
async function renderFrame(characterVisibleLeftRatio?: number) {
  await act(async () => {
    root.render(
      <WorkspaceFrame
        characterSrc="character.png"
        characterAlt="Tutor character"
        characterVisibleLeftRatio={characterVisibleLeftRatio}
      >
        <main>Schedule</main>
      </WorkspaceFrame>,
    );
  });
}

it('publishes a ratio-specific inset without changing character dimensions', async () => {
  const visibleLeftRatio = 0.03;
  setViewport(1920, 1080);
  await renderFrame(visibleLeftRatio);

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
    1920 - characterWidth - characterRight + characterWidth * visibleLeftRatio;

  expect(characterWidth).toBeCloseTo(576, 6);
  expect(firstVisiblePixel).toBeCloseTo(scheduleWidth + SCHEDULE_CHARACTER_GAP, 6);
});
```

- [ ] **Step 2: Run focused tests and verify RED**

```powershell
npm.cmd test -- src/characterArtwork.test.ts src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
```

Expected: FAIL because the dark asset/configuration do not exist, the layout function has no fifth argument, and `WorkspaceFrame` has no ratio prop.

- [ ] **Step 3: Add a reproducible transparent-canvas preparation command**

Install Sharp as a development dependency and register the command:

```powershell
npm.cmd install --save-dev sharp
```

Add to `package.json` scripts:

```json
"prepare:character": "node scripts/prepare-character.mjs"
```

Create `scripts/prepare-character.mjs`:

```js
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';

const [inputArgument, outputArgument, metadataArgument] = process.argv.slice(2);
if (!inputArgument || !outputArgument || !metadataArgument) {
  throw new Error(
    'Usage: npm run prepare:character -- <input.png> <output.png> <metadata.json>',
  );
}

const width = 2988;
const height = 4608;
const alphaThreshold = 16;
const minimumVisiblePixelsPerColumn = 4;
const inputPath = resolve(inputArgument);
const outputPath = resolve(outputArgument);
const metadataPath = resolve(metadataArgument);

await mkdir(dirname(outputPath), { recursive: true });
await mkdir(dirname(metadataPath), { recursive: true });

const normalizedPng = await sharp(inputPath)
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

await sharp(normalizedPng).toFile(outputPath);

const { data, info } = await sharp(normalizedPng)
  .raw()
  .toBuffer({ resolveWithObject: true });

let visibleLeftX = info.width;
for (let x = 0; x < info.width; x += 1) {
  let visiblePixels = 0;
  for (let y = 0; y < info.height; y += 1) {
    const alpha = data[(y * info.width + x) * info.channels + 3];
    if (alpha >= alphaThreshold) visiblePixels += 1;
  }
  if (visiblePixels >= minimumVisiblePixelsPerColumn) {
    visibleLeftX = x;
    break;
  }
}

if (visibleLeftX === info.width) {
  throw new Error('Prepared character has no visible alpha content');
}

const cornerAlpha = [
  data[3],
  data[(info.width - 1) * info.channels + 3],
  data[((info.height - 1) * info.width) * info.channels + 3],
  data[(info.height * info.width - 1) * info.channels + 3],
];
if (cornerAlpha.some((alpha) => alpha >= alphaThreshold)) {
  throw new Error('Prepared character still has an opaque canvas background');
}

const metadata = {
  width: info.width,
  height: info.height,
  visibleLeftX,
  visibleLeftRatio: visibleLeftX / info.width,
};
await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(metadata));
```

- [ ] **Step 4: Remove the supplied illustration background and normalize the result**

Use the `imagegen` edit tool with the user's supplied image and this exact instruction:

```text
Remove only the pale background from this Zhongli illustration and return a transparent PNG. Preserve the complete character exactly: hair, face, glasses, earrings, open jacket, body, legs, shoes, book, whip from handle to tip, trailing translucent fabric, tassels, and gold clothing details. Remove isolated decorative sparkles that belong to the background. Do not redraw, restyle, crop, stretch, add objects, or alter the pose. Keep clean antialiased edges and preserve partial transparency in fabric and fine hair.
```

Save the tool result to a temporary PNG outside `src/assets` and assign the concrete absolute path returned by the image-editing tool to `$generatedCharacterPath`. Then pass it to the deterministic command:

```powershell
npm.cmd run prepare:character -- $generatedCharacterPath src/assets/ultimate-dark.png src/assets/ultimate-dark.meta.json
```

The first positional argument is the concrete local path returned by the image-editing tool. Expected: the command prints JSON containing `"width":2988`, `"height":4608`, a finite `visibleLeftX`, and `visibleLeftRatio` between `0` and `1`; the four canvas corners are transparent or the command fails.

Inspect `src/assets/ultimate-dark.png` with the image viewer at original detail. Confirm that the background and isolated background sparkles are absent, the full meaningful silhouette is present, semi-transparent fabric remains natural, and no part is cropped or distorted.

- [ ] **Step 5: Define the per-theme artwork configuration**

Create `src/characterArtwork.ts`:

```ts
import lightZhongli from './assets/ultimate.png';
import darkZhongli from './assets/ultimate-dark.png';
import darkMetadata from './assets/ultimate-dark.meta.json';
import type { Theme } from './theme';
import { CHARACTER_VISIBLE_LEFT_RATIO } from './workspaceScale';

export type CharacterArtwork = {
  src: string;
  alt: string;
  visibleLeftRatio: number;
};

export const CHARACTER_ARTWORK: Record<Theme, CharacterArtwork> = {
  light: {
    src: lightZhongli,
    alt: 'Чжун Ли',
    visibleLeftRatio: CHARACTER_VISIBLE_LEFT_RATIO,
  },
  dark: {
    src: darkZhongli,
    alt: 'Чжун Ли',
    visibleLeftRatio: darkMetadata.visibleLeftRatio,
  },
};
```

- [ ] **Step 6: Accept and validate an asset-specific visible-left ratio**

In `src/workspaceScale.ts`, extend the function signature and normalize the optional ratio:

```ts
export function calculateZoomAwareWorkspaceLayout(
  width: number,
  height: number,
  currentPixelRatio: number,
  initialPixelRatio: number,
  characterVisibleLeftRatio = CHARACTER_VISIBLE_LEFT_RATIO,
): ZoomAwareWorkspaceLayout {
```

Before calculating `normalizedCharacterVisibleLeftInset`, add:

```ts
const safeCharacterVisibleLeftRatio =
  Number.isFinite(characterVisibleLeftRatio)
  && characterVisibleLeftRatio >= 0
  && characterVisibleLeftRatio <= 1
    ? characterVisibleLeftRatio
    : CHARACTER_VISIBLE_LEFT_RATIO;
```

Use it only in display positioning:

```ts
const normalizedCharacterVisibleLeftInset =
  normalizedLayout.characterWidth * safeCharacterVisibleLeftRatio;
```

Do not pass it into `calculateDesktopWorkspaceLayout`; schedule size must remain asset-independent.

In `src/WorkspaceFrame.tsx`, extend the props and default:

```tsx
export type WorkspaceFrameProps = PropsWithChildren<{
  characterSrc: string;
  characterAlt: string;
  characterVisibleLeftRatio?: number;
}>;

export function WorkspaceFrame({
  children,
  characterSrc,
  characterAlt,
  characterVisibleLeftRatio = CHARACTER_VISIBLE_LEFT_RATIO,
}: WorkspaceFrameProps): JSX.Element {
```

Import `CHARACTER_VISIBLE_LEFT_RATIO` and pass the value as the fifth layout argument. Keep `MOBILE_WORKSPACE_LAYOUT` unchanged.

- [ ] **Step 7: Run focused tests, full verification, and inspect the binary scope**

```powershell
npm.cmd test -- src/characterArtwork.test.ts src/workspaceScale.test.ts src/WorkspaceFrame.test.tsx
npm.cmd test
npm.cmd run build
git diff --check
git status --short
```

Expected: artwork metadata, ratio-specific collision geometry, existing default geometry, normal resize, Ctrl zoom, and mobile tests all pass; the build succeeds. `src/assets/ultimate.png` must not appear as modified.

- [ ] **Step 8: Commit the asset and collision configuration**

```powershell
git add -- package.json package-lock.json scripts/prepare-character.mjs src/assets/ultimate-dark.png src/assets/ultimate-dark.meta.json src/characterArtwork.ts src/characterArtwork.test.ts src/workspaceScale.ts src/workspaceScale.test.ts src/WorkspaceFrame.tsx src/WorkspaceFrame.test.tsx
git commit -m "Add dark Zhongli artwork configuration"
```

---

### Task 3: Add the accessible toggle and switch artwork in every view

**Files:**
- Create: `src/ThemeToggle.tsx`
- Create: `src/App.theme.test.tsx`
- Modify: `src/App.tsx:1-810`
- Modify: `src/styles.css:120-310`
- Modify: `src/App.workspaceScaling.test.tsx:85-120`

**Interfaces:**
- Consumes: `Theme`, `getNextTheme()`, and `CHARACTER_ARTWORK`
- Produces: `ThemeToggleProps = { theme: Theme; onToggle: () => void; className?: string }`
- Passes: `characterVisibleLeftRatio={activeCharacter.visibleLeftRatio}` to `WorkspaceFrame`
- Preserves: existing control heights and login/schedule geometry

- [ ] **Step 1: Add failing login and authenticated integration tests**

Create the complete `src/App.theme.test.tsx`:

```tsx
// @vitest-environment happy-dom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
}));

const storageMocks = vi.hoisted(() => ({
  loadLessons: vi.fn(),
  loadStudents: vi.fn(),
}));

const accessMocks = vi.hoisted(() => ({
  loadCurrentAccessLevel: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: authMocks.getSession,
      onAuthStateChange: authMocks.onAuthStateChange,
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
    },
  },
}));

vi.mock('./scheduleStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./scheduleStorage')>();
  return {
    ...actual,
    getTodayIso: () => '2026-08-10',
    loadLessons: storageMocks.loadLessons,
    loadStudents: storageMocks.loadStudents,
  };
});

vi.mock('./accessControl', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./accessControl')>();
  return {
    ...actual,
    loadCurrentAccessLevel: accessMocks.loadCurrentAccessLevel,
  };
});

import { App } from './App';

class TestResizeObserver implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe('application theme integration', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    globalThis.ResizeObserver = TestResizeObserver;
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    document.documentElement.style.colorScheme = '';
    authMocks.getSession.mockReset();
    authMocks.unsubscribe.mockReset();
    authMocks.onAuthStateChange.mockReset().mockReturnValue({
      data: { subscription: { unsubscribe: authMocks.unsubscribe } },
    });
    storageMocks.loadLessons.mockReset().mockResolvedValue([]);
    storageMocks.loadStudents.mockReset().mockResolvedValue([]);
    accessMocks.loadCurrentAccessLevel.mockReset().mockResolvedValue('editor');
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    document.documentElement.style.colorScheme = '';
    vi.restoreAllMocks();
  });

  it('switches the login theme, artwork, accessible action, and saved preference', async () => {
    authMocks.getSession.mockResolvedValue({ data: { session: null } });

    await act(async () => {
      root.render(<App initialTheme="dark" />);
    });

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(container.querySelector<HTMLImageElement>('.login-character img')?.src)
      .toContain('ultimate-dark.png');

    const toggle = container.querySelector<HTMLButtonElement>(
      '[aria-label="Включить светлую тему"]',
    );
    expect(toggle).not.toBeNull();

    await act(async () => toggle?.click());

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('golden-schedule-theme')).toBe('light');
    expect(toggle?.getAttribute('aria-label')).toBe('Включить тёмную тему');
    expect(container.querySelector<HTMLImageElement>('.login-character img')?.src)
      .toContain('ultimate.png');
  });

  it('switches authenticated presentation without reloading data or geometry', async () => {
    authMocks.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
    });

    await act(async () => {
      root.render(<App initialTheme="dark" />);
    });

    const workspace = container.querySelector<HTMLElement>('.workspace-viewport');
    const scheduleScale = workspace?.style.getPropertyValue('--workspace-scale');
    const toggle = container.querySelector<HTMLButtonElement>(
      '[aria-label="Включить светлую тему"]',
    );

    expect(container.querySelector<HTMLImageElement>('.workspace-character img')?.src)
      .toContain('ultimate-dark.png');
    expect(toggle).not.toBeNull();
    expect(container.querySelector('.week-controls .theme-toggle')).not.toBeNull();

    await act(async () => toggle?.click());

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(container.querySelector('.workspace-viewport')).toBe(workspace);
    expect(workspace?.style.getPropertyValue('--workspace-scale')).toBe(scheduleScale);
    expect(storageMocks.loadLessons).toHaveBeenCalledTimes(1);
    expect(storageMocks.loadStudents).toHaveBeenCalledTimes(1);
    expect(container.querySelector<HTMLImageElement>('.workspace-character img')?.src)
      .toContain('ultimate.png');
  });
});
```

Update the existing light-theme assertions in `src/App.workspaceScaling.test.tsx` to render `<App initialTheme="light" />`; keep both assertions pinned to `ultimate.png`.

- [ ] **Step 2: Run the focused integration tests and verify RED**

```powershell
npm.cmd test -- src/App.theme.test.tsx src/App.workspaceScaling.test.tsx
```

Expected: the new file fails because there is no toggle and `App` still imports one portrait directly. Existing light integration assertions remain green.

- [ ] **Step 3: Create the focused toggle component**

Create `src/ThemeToggle.tsx`:

```tsx
import { Moon, Sun } from 'lucide-react';
import type { Theme } from './theme';

export type ThemeToggleProps = {
  theme: Theme;
  onToggle: () => void;
  className?: string;
};

export function ThemeToggle({
  theme,
  onToggle,
  className,
}: ThemeToggleProps): JSX.Element {
  const isDark = theme === 'dark';
  const label = isDark ? 'Включить светлую тему' : 'Включить тёмную тему';

  return (
    <button
      type="button"
      className={['icon-button', 'theme-toggle', className].filter(Boolean).join(' ')}
      onClick={onToggle}
      title={label}
      aria-label={label}
      aria-pressed={isDark}
    >
      {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}
```

- [ ] **Step 4: Integrate one theme state with both layouts and artwork configurations**

In `src/App.tsx`, remove the direct `ultimate.png` import and add:

```tsx
import { CHARACTER_ARTWORK } from './characterArtwork';
import { ThemeToggle } from './ThemeToggle';
import { getNextTheme } from './theme';
```

After the state declarations, derive the presentation and action:

```tsx
const activeCharacter = CHARACTER_ARTWORK[theme];
const toggleTheme = () => setTheme((currentTheme) => getNextTheme(currentTheme));
```

In the unauthenticated login shell, render the control as the first child and switch the image:

```tsx
<ThemeToggle
  theme={theme}
  onToggle={toggleTheme}
  className="login-theme-toggle"
/>
```

```tsx
<img src={activeCharacter.src} alt={activeCharacter.alt} />
```

In authenticated controls, place the same component before the Mora price button:

```tsx
<ThemeToggle theme={theme} onToggle={toggleTheme} />
```

Pass the complete character presentation to the workspace:

```tsx
<WorkspaceFrame
  characterSrc={activeCharacter.src}
  characterAlt={activeCharacter.alt}
  characterVisibleLeftRatio={activeCharacter.visibleLeftRatio}
>
```

- [ ] **Step 5: Add structural styles without changing palette yet**

In `src/styles.css`, add:

```css
.theme-toggle svg {
  pointer-events: none;
}

.login-theme-toggle {
  position: fixed;
  top: 18px;
  left: 18px;
  z-index: 2;
}
```

At `max-width: 760px`, keep it clear of the app's `10px` side inset:

```css
.login-theme-toggle {
  top: 10px;
  left: 10px;
}
```

Do not alter `.week-controls`, `.topbar`, `.login-card`, or image dimensions.

- [ ] **Step 6: Run focused tests and the full build**

```powershell
npm.cmd test -- src/App.theme.test.tsx src/App.workspaceScaling.test.tsx src/characterArtwork.test.ts src/WorkspaceFrame.test.tsx
npm.cmd test
npm.cmd run build
git diff --check
```

Expected: both themes select the correct image in login and authenticated views; the action label changes after a click; the preference is saved; existing workspace geometry and light asset assertions pass; the production build succeeds.

- [ ] **Step 7: Commit the theme control and artwork switching**

```powershell
git add -- src/ThemeToggle.tsx src/App.theme.test.tsx src/App.tsx src/App.workspaceScaling.test.tsx src/styles.css
git commit -m "Add light and dark theme toggle"
```

---

### Task 4: Convert the interface to semantic color tokens and add the dark palette

**Files:**
- Create: `src/themeStyles.test.ts`
- Modify: `src/styles.css:1-975`

**Interfaces:**
- Consumes: root `data-theme="light" | "dark"`
- Produces: semantic CSS variables used by every themed component
- Preserves: all geometry, spacing, typography, breakpoints, asset URLs, and animation timing

- [ ] **Step 1: Add RED stylesheet contract tests**

Create `src/themeStyles.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const styles = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');

describe('theme stylesheet contract', () => {
  it('defines semantic light defaults and dark overrides', () => {
    for (const token of [
      '--page-background',
      '--page-overlay',
      '--surface-panel',
      '--surface-control',
      '--surface-field',
      '--text-primary',
      '--text-secondary',
      '--border-default',
      '--focus-ring',
      '--calendar-art-filter',
      '--lesson-english-background',
      '--lesson-physics-background',
      '--modal-backdrop',
    ]) {
      expect(styles).toContain(`${token}:`);
    }

    expect(styles).toMatch(/:root\[data-theme=['"]dark['"]\]\s*\{/);
  });

  it('routes critical components through semantic variables', () => {
    expect(styles).toMatch(/:root\s*\{[^}]*color:\s*var\(--text-primary\)[^}]*background:\s*var\(--page-background\)/s);
    expect(styles).toMatch(/\.calendar::before\s*\{[^}]*filter:\s*var\(--calendar-art-filter\)/s);
    expect(styles).toMatch(/\.lesson-card\.subject-english[^}]*background:\s*var\(--lesson-english-background\)/s);
    expect(styles).toMatch(/\.lesson-card\.subject-physics[^}]*background:\s*var\(--lesson-physics-background\)/s);
    expect(styles).toMatch(/\.modal-backdrop\s*\{[^}]*background:\s*var\(--modal-backdrop\)/s);
  });
});
```

- [ ] **Step 2: Run the stylesheet test and verify RED**

```powershell
npm.cmd test -- src/themeStyles.test.ts
```

Expected: FAIL because the current stylesheet contains direct light-theme colors and no dark root override.

- [ ] **Step 3: Define the complete semantic token layer**

At the start of `src/styles.css`, keep existing typography declarations but replace direct root colors with these light defaults:

```css
:root {
  color-scheme: light;
  --page-background: linear-gradient(rgba(255, 250, 238, 0.9), rgba(255, 250, 238, 0.9)), repeating-linear-gradient(135deg, rgba(180, 132, 52, 0.12) 0 1px, transparent 1px 28px), #f6efe0;
  --page-overlay: linear-gradient(90deg, rgba(32, 21, 16, 0.09), transparent 18%, transparent 82%, rgba(32, 21, 16, 0.09)), linear-gradient(180deg, rgba(47, 77, 71, 0.11), transparent 220px);
  --surface-panel: linear-gradient(130deg, rgba(255, 251, 240, 0.95), rgba(236, 220, 181, 0.9)), repeating-linear-gradient(90deg, rgba(176, 128, 45, 0.12) 0 1px, transparent 1px 34px);
  --surface-login: linear-gradient(130deg, rgba(255, 251, 240, 0.96), rgba(236, 220, 181, 0.92)), repeating-linear-gradient(90deg, rgba(176, 128, 45, 0.12) 0 1px, transparent 1px 34px);
  --surface-panel-strong: linear-gradient(rgba(255, 251, 240, 0.97), rgba(255, 251, 240, 0.97)), repeating-linear-gradient(135deg, rgba(176, 128, 45, 0.12) 0 1px, transparent 1px 24px);
  --surface-toolbar: rgba(255, 251, 240, 0.78);
  --surface-control: rgba(255, 251, 240, 0.92);
  --surface-control-hover: #fff8e6;
  --surface-field: rgba(255, 255, 255, 0.88);
  --surface-subtle: rgba(255, 255, 255, 0.42);
  --surface-group: rgba(255, 255, 255, 0.34);
  --surface-segmented: rgba(255, 255, 255, 0.54);
  --surface-student-input: rgba(255, 255, 255, 0.74);
  --surface-item: rgba(255, 251, 240, 0.78);
  --text-primary: #241914;
  --text-heading: #2a1b15;
  --text-secondary: #5d4631;
  --text-muted: #74501f;
  --text-accent: #8a6022;
  --text-on-accent: #fff9e8;
  --border-default: rgba(172, 126, 47, 0.38);
  --border-panel: rgba(173, 127, 48, 0.34);
  --border-soft: rgba(172, 126, 47, 0.24);
  --border-softer: rgba(172, 126, 47, 0.22);
  --border-input-subtle: rgba(172, 126, 47, 0.28);
  --border-strong: rgba(172, 126, 47, 0.45);
  --border-accent: #d7a33d;
  --focus-ring: rgba(215, 163, 61, 0.2);
  --shadow-panel: 0 18px 45px rgba(55, 34, 18, 0.12);
  --shadow-inset: inset 0 1px 0 rgba(255, 255, 255, 0.62);
  --shadow-control-inset: inset 0 1px 0 rgba(255, 255, 255, 0.7);
  --shadow-card: 0 12px 24px rgba(55, 34, 18, 0.18);
  --shadow-character: drop-shadow(0 20px 22px rgba(0, 0, 0, 0.32));
  --accent-background: linear-gradient(180deg, #d7a33d, #a66e22);
  --danger-text: #8b3d2c;
  --danger-border: rgba(139, 61, 44, 0.34);
  --danger-background: rgba(139, 61, 44, 0.08);
  --error-border: rgba(139, 61, 44, 0.28);
  --error-background: rgba(255, 243, 223, 0.82);
  --error-text: #8b3d2c;
  --status-background: #fff3df;
  --status-text: #8a3e16;
  --storage-border: rgba(177, 132, 52, 0.48);
  --storage-background: linear-gradient(180deg, rgba(255, 246, 220, 0.94), rgba(232, 191, 95, 0.28)), rgba(255, 251, 240, 0.86);
  --storage-text: #6f451b;
  --storage-online-border: rgba(215, 163, 61, 0.68);
  --storage-online-background: linear-gradient(180deg, rgba(255, 242, 198, 0.96), rgba(190, 126, 36, 0.38)), rgba(255, 251, 240, 0.92);
  --storage-online-text: #5f3516;
  --calendar-background: linear-gradient(rgba(255, 252, 244, 0.92), rgba(255, 252, 244, 0.92)), #fffaf0;
  --calendar-art-horizontal: linear-gradient(90deg, rgba(255, 252, 244, 0.22) 0%, rgba(255, 252, 244, 0.34) 58%, rgba(255, 252, 244, 0.56) 100%);
  --calendar-art-vertical: linear-gradient(180deg, rgba(236, 220, 181, 0.36), rgba(255, 252, 244, 0.2) 44%, rgba(255, 252, 244, 0.5));
  --calendar-art-radial: radial-gradient(circle at 18% 0%, rgba(215, 163, 61, 0.28), transparent 36%);
  --calendar-art-base: linear-gradient(180deg, #f0dfbf 0%, #fff5df 45%, #f8ead0 100%);
  --calendar-art-opacity: 0.5;
  --calendar-art-filter: none;
  --calendar-header: linear-gradient(180deg, rgba(55, 35, 24, 0.98), rgba(88, 57, 32, 0.98)), #372318;
  --calendar-header-border: rgba(221, 173, 74, 0.45);
  --calendar-time-border: rgba(145, 103, 43, 0.4);
  --calendar-day-border: rgba(232, 191, 95, 0.32);
  --calendar-row-border: rgba(145, 103, 43, 0.38);
  --calendar-time-text: #8a6022;
  --calendar-time-heading: #e8bf5f;
  --calendar-day-text: #fff5da;
  --calendar-day-date: #d9bc7a;
  --calendar-grid: rgba(145, 103, 43, 0.34);
  --calendar-slot: rgba(255, 252, 244, 0.42);
  --calendar-slot-hover: rgba(232, 191, 95, 0.14);
  --lesson-english-background: linear-gradient(180deg, #fff5e7, #e2c8a6);
  --lesson-english-border: rgba(101, 74, 49, 0.72);
  --lesson-english-accent: #7d6042;
  --lesson-physics-background: linear-gradient(180deg, #fff4c9, #f0cf7c);
  --lesson-physics-border: rgba(184, 132, 37, 0.68);
  --lesson-physics-accent: #d7a33d;
  --lesson-card-background: #ffffff;
  --lesson-card-label: #74501f;
  --lesson-card-text: #241914;
  --lesson-card-secondary: #4f3d2c;
  --lesson-card-price: #3f2a16;
  --lesson-english-label: #654a31;
  --segmented-label: #6b5139;
  --link-text: #7b501b;
  --link-hover: #a66e22;
  --modal-backdrop: rgba(31, 22, 18, 0.5);
  color: var(--text-primary);
  background: var(--page-background);
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-synthesis: none;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
}
```

Immediately after it, add the approved dark values:

```css
:root[data-theme='dark'] {
  color-scheme: dark;
  --page-background: linear-gradient(rgba(18, 12, 9, 0.94), rgba(18, 12, 9, 0.94)), repeating-linear-gradient(135deg, rgba(215, 169, 88, 0.07) 0 1px, transparent 1px 28px), #120c09;
  --page-overlay: linear-gradient(90deg, rgba(0, 0, 0, 0.28), transparent 20%, transparent 80%, rgba(0, 0, 0, 0.34)), linear-gradient(180deg, rgba(111, 75, 44, 0.15), transparent 240px);
  --surface-panel: linear-gradient(130deg, rgba(53, 35, 25, 0.97), rgba(30, 19, 14, 0.96)), repeating-linear-gradient(90deg, rgba(215, 169, 88, 0.07) 0 1px, transparent 1px 34px);
  --surface-login: linear-gradient(130deg, rgba(53, 35, 25, 0.98), rgba(30, 19, 14, 0.97)), repeating-linear-gradient(90deg, rgba(215, 169, 88, 0.07) 0 1px, transparent 1px 34px);
  --surface-panel-strong: linear-gradient(rgba(43, 28, 20, 0.98), rgba(33, 22, 16, 0.98)), repeating-linear-gradient(135deg, rgba(215, 169, 88, 0.07) 0 1px, transparent 1px 24px);
  --surface-toolbar: rgba(43, 28, 20, 0.94);
  --surface-control: rgba(53, 35, 25, 0.96);
  --surface-control-hover: #463022;
  --surface-field: rgba(25, 16, 12, 0.92);
  --surface-subtle: rgba(111, 75, 44, 0.18);
  --surface-group: rgba(111, 75, 44, 0.14);
  --surface-segmented: rgba(17, 11, 8, 0.55);
  --surface-student-input: rgba(17, 11, 8, 0.78);
  --surface-item: rgba(53, 35, 25, 0.82);
  --text-primary: #f4e7d2;
  --text-heading: #f4e7d2;
  --text-secondary: #d4c0a8;
  --text-muted: #bca68e;
  --text-accent: #d7a958;
  --text-on-accent: #1b110c;
  --border-default: rgba(139, 94, 55, 0.72);
  --border-panel: rgba(139, 94, 55, 0.64);
  --border-soft: rgba(111, 75, 44, 0.55);
  --border-softer: rgba(111, 75, 44, 0.44);
  --border-input-subtle: rgba(139, 94, 55, 0.58);
  --border-strong: rgba(169, 116, 67, 0.82);
  --border-accent: #d7a958;
  --focus-ring: rgba(240, 200, 117, 0.3);
  --shadow-panel: 0 18px 45px rgba(0, 0, 0, 0.34);
  --shadow-inset: inset 0 1px 0 rgba(240, 200, 117, 0.08);
  --shadow-control-inset: inset 0 1px 0 rgba(240, 200, 117, 0.1);
  --shadow-card: 0 12px 24px rgba(0, 0, 0, 0.32);
  --shadow-character: drop-shadow(0 20px 24px rgba(0, 0, 0, 0.5));
  --accent-background: linear-gradient(180deg, #d7a958, #9b6428);
  --danger-text: #e2a08d;
  --danger-border: rgba(201, 121, 99, 0.58);
  --danger-background: rgba(125, 54, 39, 0.24);
  --error-border: rgba(201, 121, 99, 0.58);
  --error-background: rgba(125, 54, 39, 0.24);
  --error-text: #e2a08d;
  --status-background: #3b2418;
  --status-text: #efbd72;
  --storage-border: rgba(169, 116, 67, 0.72);
  --storage-background: linear-gradient(180deg, rgba(71, 47, 32, 0.96), rgba(43, 28, 20, 0.96)), #2b1c14;
  --storage-text: #e7c58e;
  --storage-online-border: rgba(215, 169, 88, 0.76);
  --storage-online-background: linear-gradient(180deg, rgba(82, 56, 32, 0.98), rgba(52, 34, 21, 0.98)), #352319;
  --storage-online-text: #f0c875;
  --calendar-background: linear-gradient(rgba(24, 15, 11, 0.88), rgba(24, 15, 11, 0.88)), #17100c;
  --calendar-art-horizontal: linear-gradient(90deg, rgba(18, 12, 9, 0.64) 0%, rgba(25, 16, 12, 0.54) 58%, rgba(18, 12, 9, 0.76) 100%);
  --calendar-art-vertical: linear-gradient(180deg, rgba(53, 35, 25, 0.48), rgba(18, 12, 9, 0.64) 48%, rgba(18, 12, 9, 0.82));
  --calendar-art-radial: radial-gradient(circle at 18% 0%, rgba(215, 169, 88, 0.14), transparent 36%);
  --calendar-art-base: linear-gradient(180deg, #332219 0%, #211610 48%, #120c09 100%);
  --calendar-art-opacity: 0.72;
  --calendar-art-filter: sepia(0.28) saturate(0.72) brightness(0.56) contrast(1.08);
  --calendar-header: linear-gradient(180deg, #160d09, #332016), #160d09;
  --calendar-header-border: rgba(215, 169, 88, 0.5);
  --calendar-time-border: rgba(139, 94, 55, 0.52);
  --calendar-day-border: rgba(215, 169, 88, 0.32);
  --calendar-row-border: rgba(139, 94, 55, 0.5);
  --calendar-time-text: #d7a958;
  --calendar-time-heading: #f0c875;
  --calendar-day-text: #f4e7d2;
  --calendar-day-date: #d7a958;
  --calendar-grid: rgba(139, 94, 55, 0.5);
  --calendar-slot: rgba(43, 28, 20, 0.52);
  --calendar-slot-hover: rgba(215, 169, 88, 0.16);
  --lesson-english-background: linear-gradient(180deg, #4a3324, #2c1d15);
  --lesson-english-border: rgba(169, 122, 74, 0.82);
  --lesson-english-accent: #a97a4a;
  --lesson-physics-background: linear-gradient(180deg, #4a4025, #2d2819);
  --lesson-physics-border: rgba(215, 169, 88, 0.78);
  --lesson-physics-accent: #d7a958;
  --lesson-card-background: #352319;
  --lesson-card-label: #e1bd84;
  --lesson-card-text: #f4e7d2;
  --lesson-card-secondary: #d2bda4;
  --lesson-card-price: #f0c875;
  --lesson-english-label: #d8b997;
  --segmented-label: #d4c0a8;
  --link-text: #d7a958;
  --link-hover: #f0c875;
  --modal-backdrop: rgba(7, 4, 3, 0.72);
}
```

- [ ] **Step 4: Route all themed component declarations through the tokens**

Replace direct themed declarations throughout `src/styles.css` using this exact ownership map:

| Selectors | Variables |
| --- | --- |
| `body::before` | `--page-overlay` |
| `.workspace-character img`, `.login-character img` | `--shadow-character` |
| common bordered panels | `--border-default`, `--shadow-panel`, `--shadow-inset` |
| `.hero-copy`, `.login-card`, `.lesson-modal` | `--surface-panel`, `--surface-login`, `--surface-panel-strong` respectively |
| headings, labels, metadata, links | `--text-heading`, `--text-primary`, `--text-secondary`, `--text-muted`, `--text-accent` |
| buttons | `--surface-control`, `--surface-control-hover`, `--border-strong`, `--border-accent`, `--text-heading`, `--shadow-inset` |
| inputs, selects, textareas | `--surface-field`, `--border-default`, `--text-primary`, `--border-accent`, `--focus-ring` |
| `.calendar-toolbar` | `--surface-toolbar`, `--text-secondary` |
| `.status-message`, `.auth-error` | status tokens and error tokens respectively |
| `.storage-status`, `.storage-status[data-mode='online']` | storage/default-online background, border, and text tokens |
| `.calendar` | `--calendar-background` |
| `.calendar::before` | artwork overlay/base variables, `--calendar-art-opacity`, `--calendar-art-filter` |
| `.calendar-header` | `--calendar-header` |
| calendar rows/cells/slots | `--calendar-grid`, `--calendar-slot`, `--calendar-slot-hover` |
| English lesson cards | `--lesson-english-background`, `--lesson-english-border`, `--lesson-english-accent` |
| Physics lesson cards | `--lesson-physics-background`, `--lesson-physics-border`, `--lesson-physics-accent` |
| all lesson-card text | label, primary, secondary, price, and English-label lesson tokens |
| `.modal-backdrop` | `--modal-backdrop` |
| segmented control and student forms/groups/items | segmented/group/student-input surfaces and default/soft/softer/subtle-input borders |
| `.link-button` and hover | `--link-text`, `--link-hover` |
| destructive controls | `--danger-text`, `--danger-border`, `--danger-background` |

Build `.calendar::before` with the unchanged classroom asset URLs between the theme-controlled layers:

```css
background:
  var(--calendar-art-horizontal),
  var(--calendar-art-vertical),
  url("./assets/chibi-classroom-no-kinich.png") left top / auto min(100%, 945px) no-repeat,
  url("./assets/chibi-classroom-no-kinich.png") center / cover no-repeat,
  var(--calendar-art-radial),
  var(--calendar-art-base);
opacity: var(--calendar-art-opacity);
filter: var(--calendar-art-filter);
```

Add a visible keyboard focus treatment shared by the new and existing controls:

```css
.icon-button:focus-visible,
.today-button:focus-visible,
.price-toggle-button:focus-visible,
.primary-button:focus-visible,
.danger-button:focus-visible,
.link-button:focus-visible {
  border-color: var(--border-accent);
  outline: 3px solid var(--focus-ring);
  outline-offset: 1px;
}
```

Keep the Mora SVG gradient literals unchanged because the coin remains a theme-independent gold illustration. Keep every size, margin, padding, grid definition, position, breakpoint, `z-index`, and transition duration byte-for-byte unless formatting the declaration touched by a token replacement requires a line wrap.

- [ ] **Step 5: Run stylesheet, integration, and complete verification**

```powershell
npm.cmd test -- src/themeStyles.test.ts src/App.theme.test.tsx src/App.workspaceScaling.test.tsx src/WorkspaceFrame.test.tsx
npm.cmd test
npm.cmd run build
git diff --check
```

Expected: both stylesheet contract tests and all application tests pass; TypeScript/Vite build succeeds; no theme switch changes workspace numeric expectations.

- [ ] **Step 6: Audit remaining direct colors and light-theme preservation**

```powershell
rg -n "#[0-9a-fA-F]{3,8}|rgba?\(" src/styles.css
git diff -- src/styles.css
```

Expected: remaining direct colors are confined to the two token blocks and the intentionally unchanged Mora SVG styling. Confirm from the diff that no geometry or responsive declaration changed and that every former light literal is represented by the same value in the default tokens.

- [ ] **Step 7: Commit the semantic theme styling**

```powershell
git add -- src/styles.css src/themeStyles.test.ts
git commit -m "Style dark brown schedule theme"
```

---

### Task 5: Verify visual quality, persistence, and collision safety

**Files:**
- Verify only: all files changed by Tasks 1-4
- Modify only if a verification criterion fails: the smallest owning file from Tasks 1-4 and its focused test

**Interfaces:**
- Consumes: the four committed implementation tasks
- Produces: a clean, locally running, visually reviewed feature
- Preserves: no push/deploy and the existing port `5173`

- [ ] **Step 1: Run the complete automated quality gate**

```powershell
npm.cmd test
npm.cmd run build
git diff --check origin/main..HEAD
git status --short --branch
```

Expected: the complete Vitest suite passes, the production build succeeds, all local commits have no whitespace errors, and the working tree is clean.

- [ ] **Step 2: Confirm the local site remains reachable**

```powershell
(Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:5173/').StatusCode
```

Expected: `200`. Do not restart or stop the healthy server.

- [ ] **Step 3: Inspect both login themes in the browser**

At `http://127.0.0.1:5173/`, verify:

- the first visit with `golden-schedule-theme` removed is light;
- the moon button changes to dark immediately and its accessible action becomes `Включить светлую тему`;
- reload preserves dark; switching back and reloading preserves light;
- the login card does not move when toggled;
- `ultimate.png` appears only in light and `ultimate-dark.png` only in dark;
- the dark portrait has no pale rectangle, lost whip/book/fabric, opaque fringe, crop, or distortion;
- the login toggle is visible and keyboard-focusable at desktop and mobile widths.

- [ ] **Step 4: Inspect authenticated UI and every elevated surface**

In both themes, open and inspect the weekly schedule, lesson editor, recurring-lesson controls, student manager, price controls, empty/loading/error states, and modal backdrops. Confirm:

- light colors match the pre-feature appearance;
- dark surfaces follow the brown elevation hierarchy and do not merge together;
- calendar artwork remains visible but subdued and sepia-toned;
- English and Physics cards remain distinguishable;
- text, inputs, placeholders, disabled controls, hover, destructive states, and keyboard focus are readable;
- switching theme does not close a modal, change the week, or alter lesson/student data.

- [ ] **Step 5: Verify schedule/character separation across representative geometry**

Use normal zoom and Ctrl zoom at representative desktop layouts corresponding to `1920×1080`, `1536×864` at `125%`, and a narrow desktop above `901px`. In both themes confirm:

- schedule scaling still responds to Ctrl `+` / `-`;
- character apparent dimensions remain unchanged by browser zoom;
- neither the whip nor any other visible dark-character pixel covers Sunday;
- the perceived gap remains small rather than becoming a large empty band;
- there is no horizontal page scrollbar caused by the character.

At `900px` and below, confirm the existing stacked mobile layout and character height rules remain unchanged.

- [ ] **Step 6: Correct failures only in their owning task and re-run the gate**

If a criterion fails, add or strengthen a focused regression test first, make the smallest change in the owning file, and run that focused test. Commit the verified correction before repeating Steps 1-5:

```powershell
git add -- package.json package-lock.json scripts/prepare-character.mjs src/theme.ts src/theme.test.ts src/main.tsx src/assets/ultimate-dark.png src/assets/ultimate-dark.meta.json src/characterArtwork.ts src/characterArtwork.test.ts src/workspaceScale.ts src/workspaceScale.test.ts src/WorkspaceFrame.tsx src/WorkspaceFrame.test.tsx src/ThemeToggle.tsx src/App.tsx src/App.theme.test.tsx src/App.workspaceScaling.test.tsx src/styles.css src/themeStyles.test.ts
git commit -m "Polish dark theme verification"
```

Confirm with `git diff --cached --name-only` that only the failed criterion's source and regression test are staged. Do not compensate for a character collision by shrinking the schedule or character; correct only the active asset's `visibleLeftRatio` metadata or the ratio-aware display-position calculation after confirming the asset alpha boundary.

- [ ] **Step 7: Report the local result for user inspection**

Report `http://127.0.0.1:5173/`, summarize the verified light/dark behavior and asset separation, state the final test/build results, and explicitly state that nothing was pushed or deployed. Leave the site running for the user's own visual check.
