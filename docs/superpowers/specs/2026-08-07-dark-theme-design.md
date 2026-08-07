# Dark Brown Theme Design

**Date:** 2026-08-07
**Status:** Approved in conversation; awaiting document review

## Goal

Add an explicitly selectable dark theme to Golden Schedule while preserving the current light theme, all existing layout dimensions, schedule scaling behavior, and saved application data. The dark theme uses a warm dark-brown and bronze palette and a separate Zhongli illustration supplied by the user.

## Agreed User Experience

- The application offers two explicit themes: `light` and `dark`.
- A first-time visitor sees the existing light theme.
- The application does not automatically follow the operating-system color scheme.
- Changing the theme takes effect immediately without a page reload.
- The selected theme is persisted in browser storage and restored on later visits.
- Invalid or unavailable stored values fall back safely to `light`.
- Theme controls are available both on the login screen and in the authenticated top bar.
- The control uses a moon/sun icon and an accessible label that describes the action, for example `Включить тёмную тему` or `Включить светлую тему`.
- Theme selection changes presentation only. Authentication, lessons, students, prices, dates, schedule geometry, and browser-zoom behavior remain unchanged.

## Visual Direction

### Light theme

The current light appearance remains the source of truth and must not be visually redesigned. Existing colors, backgrounds, lesson-card styling, and the current transparent `ultimate.png` Zhongli image remain unchanged.

### Dark theme

The dark theme is warm rather than neutral black. Its visual hierarchy uses several brown elevations, restrained bronze borders, cream text, and gold accents that match the replacement Zhongli illustration.

Recommended core palette:

| Role | Value | Intended use |
| --- | --- | --- |
| Page base | `#120c09` | Browser-filling background |
| Page gradient/highlight | `#1a110d` | Warm depth behind the workspace |
| Primary surface | `#211610` | Toolbars, cards, login surface |
| Raised surface | `#2b1c14` | Inputs, buttons, nested panels |
| Elevated surface | `#352319` | Modals and selected/active areas |
| Primary text | `#f4e7d2` | Main copy and labels |
| Muted text | `#bca68e` | Secondary metadata and hints |
| Bronze border | `#6f4b2c` | Dividers, grids, input outlines |
| Gold accent | `#d7a958` | Active controls and decorative accents |
| Bright gold | `#f0c875` | Focus indication and key highlights |
| Muted error | `#c97963` | Errors without a bright-red clash |

Exact gradients and transparencies may be tuned during implementation, but they must remain within this palette family and preserve readable contrast.

### Component treatment

- The page retains its subtle diagonal decorative pattern, recolored as a low-contrast bronze pattern over the dark base.
- Top bars, summary bars, login cards, side panels, and modals use distinct brown elevations so their boundaries remain visible without pale backgrounds.
- Buttons and fields use raised dark-brown surfaces, cream text, bronze borders, and a clear gold focus ring.
- The calendar header becomes the deepest brown area with cream and gold headings.
- Calendar cells use translucent dark-brown overlays over the existing classroom artwork. The artwork is dimmed and given a warm sepia-brown treatment rather than removed.
- Calendar grid lines use low-opacity bronze.
- English lesson cards use a dark cocoa/caramel family. Physics lesson cards use a dark olive-bronze family. Both retain the existing subject distinction, cream text, and a restrained gold or bronze top accent.
- Status, error, destructive, disabled, hover, focus, and selected states receive explicit dark-theme colors; no state may depend on an inherited light background.
- Modal backdrops remain dark and clearly separate dialogs from the schedule.

## Theme Architecture

### Semantic design tokens

The stylesheet will introduce semantic CSS custom properties for recurring roles instead of duplicating every component rule. Token groups should cover at least:

- page backgrounds and decoration;
- primary, raised, and elevated surfaces;
- primary and muted text;
- borders and calendar grid lines;
- accent, focus, hover, and active states;
- English and Physics lesson-card surfaces;
- success, warning, error, and destructive states;
- shadows and overlays;
- calendar artwork filters/overlays.

The default token values reproduce the current light theme. A root-level theme attribute, such as `data-theme="dark"` on `document.documentElement`, overrides only the token values and theme-specific artwork. Component selectors continue to own geometry, typography, spacing, and responsive behavior.

Direct color literals that participate in theming should be migrated to tokens. Constants that are intentionally theme-independent may remain literal only when their invariance is clear.

### Theme state and persistence

- React owns a `light | dark` theme state shared by the login and authenticated views.
- The persistence key is stable and application-specific, for example `golden-schedule-theme`.
- Startup reads only the two valid values. Missing, malformed, or inaccessible storage resolves to `light`.
- The root theme attribute is synchronized whenever state changes.
- The saved valid theme should be applied before the visible interface settles so reloads do not visibly flash the wrong theme.
- Storage failures must not prevent the application from loading or the current session from switching themes.

## Character Artwork

### Assets

- Light theme: keep the current `src/assets/ultimate.png` unchanged.
- Dark theme: create a separate transparent PNG from the newly supplied Zhongli illustration.
- Remove the light source background while preserving the complete character, whip, book, hair, clothing, translucent fabric, gold details, and fine edge quality.
- Place the processed dark artwork on a transparent canvas with the same final aspect ratio and pixel dimensions as the current character asset (`2988 × 4608`). This lets both themes reuse the same CSS sizing, caps, bottom alignment, and responsive rules.
- The source and processed dark artwork must remain a distinct file; switching themes must never overwrite the light asset.

### Layout safety

The two illustrations have different silhouettes. The dark illustration's whip and fabric can begin farther left than the current image, so character placement cannot rely on the current image's alpha boundary.

- Measure the first meaningful visible alpha boundary of each processed asset.
- Associate that boundary ratio with the corresponding theme/character asset.
- Let the workspace layout calculation receive the active character's boundary ratio rather than treating one global ratio as valid for every image.
- Keep the existing character width, height, bottom alignment, desktop width cap, and inverse correction under browser zoom.
- Preserve the current schedule width and schedule scaling behavior.
- On supported desktop layouts, the first visible part of either character must begin after the schedule's right edge with the existing small safety gap. The dark character must not cover the Sunday column.
- Preserve the current responsive behavior on narrow/mobile layouts and avoid horizontal page scrolling.
- The login portrait switches with the theme as well and retains its current dimensions and alignment.

## Theme Control Placement

- Authenticated view: add the theme button to the existing top control group without changing the overall toolbar height.
- Login view: place the same control where it is immediately discoverable but does not disturb the login card or portrait geometry.
- The icon communicates the destination theme: moon when the action enables dark mode, sun when the action enables light mode.
- The control has keyboard focus styling, button semantics, a localized accessible name, and a tooltip/title consistent with the accessible action.

## Accessibility and Quality Requirements

- Primary text, input values, calendar headings, and lesson text must remain comfortably readable against their dark surfaces.
- Focus must be visible on every interactive control in both themes.
- Hover must not be the only way to identify an interactive element.
- The theme control must be operable with keyboard and assistive technology.
- Decorative character images remain excluded from the meaningful reading order where they are currently decorative.
- Animations, if any, are limited to a brief color transition and must respect reduced-motion preferences. A transition is optional; layout animation is not required.

## Verification

Automated coverage should verify:

1. `light` is selected when no valid stored preference exists.
2. A valid saved theme is restored.
3. The toggle updates state, the root theme attribute, accessible text, and browser storage.
4. Storage read/write failures fall back without crashing.
5. Login and authenticated screens both render the appropriate character asset.
6. The current light asset remains the light-theme asset.
7. Theme switching does not change lessons, students, authentication state, schedule dimensions, or existing zoom calculations.
8. Workspace calculations use the active asset's visible-left ratio and retain the schedule safety gap.
9. The dark character does not overlap Sunday at representative desktop sizes and browser zoom levels.
10. Existing responsive and workspace-scaling tests remain green.

Manual visual checks should cover the login screen, weekly schedule, both lesson-card types, student and lesson dialogs, inputs, buttons, empty/error states, overlays, keyboard focus, browser reload, representative `Ctrl +` / `Ctrl -` zoom levels, and narrow/mobile layouts in both themes.

The production build and the full automated test suite must pass before completion.

## Non-goals

- Automatically following `prefers-color-scheme`.
- Redesigning the light theme.
- Changing character or schedule dimensions.
- Changing lesson pricing, student data, calendar behavior, or persistence formats unrelated to the theme preference.
- Providing additional selectable palettes beyond light and dark.
