import { describe, expect, it } from 'vitest';
import {
  CHARACTER_LAYOUT_RIGHT_INSET,
  CHARACTER_TRANSPARENT_LEFT_RATIO,
  CHARACTER_VISIBLE_LEFT_RATIO,
  SCHEDULE_CHARACTER_GAP,
  calculateDesktopWorkspaceLayout,
  calculateZoomAwareWorkspaceLayout,
  isDesktopWorkspace,
} from './workspaceScale';

describe('desktop workspace scale', () => {
  it('switches to desktop only above 900px', () => {
    expect(isDesktopWorkspace(900)).toBe(false);
    expect(isDesktopWorkspace(901)).toBe(true);
  });
});

describe('independent desktop workspace layout', () => {
  it('fills the width left by a width-capped character at 2048x1080', () => {
    const layout = calculateDesktopWorkspaceLayout(2048, 1080);

    expect(layout.characterWidth).toBeCloseTo(614.4, 6);
    expect(layout.characterHeight).toBeCloseTo(947.508434, 6);
    expect(layout.scheduleWidth).toBeCloseTo(1616.755020, 6);
    expect(layout.scheduleScale).toBeCloseTo(1.116543522, 6);
    expect(layout.scheduleHeight).toBeCloseTo(1205.867004, 6);
  });

  it('fills the width left by a width-capped character at 1366x768', () => {
    const layout = calculateDesktopWorkspaceLayout(1366, 768);

    expect(layout.characterWidth).toBeCloseTo(409.8, 6);
    expect(layout.characterHeight).toBeCloseTo(631.980723, 6);
    expect(layout.scheduleWidth).toBeCloseTo(1071.702811, 6);
    expect(layout.scheduleScale).toBeCloseTo(0.740126251, 6);
    expect(layout.scheduleHeight).toBeCloseTo(799.336351, 6);
  });

  it('caps the character at 30 percent on a narrow tall desktop', () => {
    const layout = calculateDesktopWorkspaceLayout(901, 1080);

    expect(layout.characterWidth).toBeCloseTo(270.3, 6);
    expect(layout.characterHeight).toBeCloseTo(416.848193, 6);
    expect(layout.scheduleWidth).toBeCloseTo(700.076305, 6);
    expect(layout.scheduleScale).toBeCloseTo(0.483478111, 6);
  });

  it('extends one transparent-band width beneath the character layer', () => {
    const viewportWidth = 1920;
    const layout = calculateDesktopWorkspaceLayout(viewportWidth, 1080);
    const characterFrameLeft = viewportWidth - layout.characterWidth - CHARACTER_LAYOUT_RIGHT_INSET;
    const firstVisibleCharacterPixel =
      characterFrameLeft + layout.characterWidth * CHARACTER_TRANSPARENT_LEFT_RATIO;
    const expectedUnderlay =
      layout.characterWidth * CHARACTER_TRANSPARENT_LEFT_RATIO;

    expect(
      layout.scheduleWidth - (firstVisibleCharacterPixel - SCHEDULE_CHARACTER_GAP),
    ).toBeCloseTo(
      expectedUnderlay,
      6,
    );
  });

  it.each([
    [0, 1080],
    [-1, 1080],
    [Number.NaN, 1080],
    [Number.POSITIVE_INFINITY, 1080],
    [1920, 0],
    [1920, -1],
    [1920, Number.NaN],
    [1920, Number.POSITIVE_INFINITY],
  ])('returns a safe fallback for invalid viewport %sx%s', (width, height) => {
    expect(calculateDesktopWorkspaceLayout(width, height)).toEqual({
      scheduleScale: 1,
      scheduleWidth: 1448,
      scheduleHeight: 1080,
      characterWidth: 0,
      characterHeight: 0,
    });
  });
});

describe('zoom-aware desktop workspace layout', () => {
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

  it.each([
    -0.01,
    1.01,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ])('falls back to the light ratio for invalid visible-left ratio %s', (invalidRatio) => {
    const viewportWidth = 1920;
    const defaultLayout = calculateZoomAwareWorkspaceLayout(
      viewportWidth,
      1080,
      1,
      1,
    );
    const layout = calculateZoomAwareWorkspaceLayout(
      viewportWidth,
      1080,
      1,
      1,
      invalidRatio,
    );
    const firstVisibleCharacterPixel =
      viewportWidth
      - layout.characterWidth
      - layout.characterRightInset
      + layout.characterWidth * CHARACTER_VISIBLE_LEFT_RATIO;

    expect(layout.characterRightInset).toBeCloseTo(
      defaultLayout.characterRightInset,
      12,
    );
    expect(firstVisibleCharacterPixel).toBeCloseTo(
      layout.scheduleViewportWidth + SCHEDULE_CHARACTER_GAP,
      6,
    );
  });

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

  it('keeps normalized schedule geometry and inversely sizes the character at 125 percent zoom', () => {
    const layout = calculateZoomAwareWorkspaceLayout(1536, 864, 1.25, 1);

    expect(layout.relativeZoom).toBe(1.25);
    expect(layout.scheduleScale).toBeCloseTo(1.045896292, 6);
    expect(layout.scheduleWidth).toBeCloseTo(1514.457831, 6);
    expect(layout.scheduleViewportWidth).toBeCloseTo(1211.566265, 6);
    expect(layout.characterWidth).toBeCloseTo(460.8, 6);
    expect(layout.characterHeight).toBeCloseTo(710.631325, 6);
    expect(layout.characterRightInset).toBeCloseTo(-89.7542168674699, 6);

    const firstVisibleCharacterPixel =
      1536
      - layout.characterWidth
      - layout.characterRightInset
      + layout.characterWidth * CHARACTER_VISIBLE_LEFT_RATIO;

    expect(firstVisibleCharacterPixel).toBeCloseTo(
      layout.scheduleViewportWidth + SCHEDULE_CHARACTER_GAP / layout.relativeZoom,
      6,
    );
  });

  it('uses the existing adaptive geometry when pixel ratio is unchanged', () => {
    const layout = calculateZoomAwareWorkspaceLayout(1600, 1080, 1, 1);

    expect(layout.relativeZoom).toBe(1);
    expect(layout.scheduleScale).toBeCloseTo(0.869278218, 6);
    expect(layout.scheduleViewportWidth).toBeCloseTo(layout.scheduleWidth, 6);
    expect(layout.characterRightInset).toBeCloseTo(-90.8273092369477, 6);
  });

  it.each([
    [0, 1],
    [-1, 1],
    [Number.NaN, 1],
    [Number.POSITIVE_INFINITY, 1],
    [1, 0],
    [1, -1],
    [1, Number.NaN],
    [1, Number.POSITIVE_INFINITY],
  ])('falls back to relative zoom 1 for pixel ratios %s and %s', (current, initial) => {
    const layout = calculateZoomAwareWorkspaceLayout(1920, 1080, current, initial);

    expect(layout.relativeZoom).toBe(1);
    expect(layout.scheduleViewportWidth).toBeCloseTo(layout.scheduleWidth, 6);
    expect(layout.characterRightInset).toBeCloseTo(-112.192771084337, 6);
  });

  it('places the first visible character pixel four pixels after the schedule', () => {
    const viewportWidth = 1920;
    const layout = calculateZoomAwareWorkspaceLayout(viewportWidth, 1080, 1, 1);
    const firstVisibleCharacterPixel =
      viewportWidth
      - layout.characterWidth
      - layout.characterRightInset
      + layout.characterWidth * CHARACTER_VISIBLE_LEFT_RATIO;

    expect(layout.scheduleWidth).toBeCloseTo(1514.457831, 6);
    expect(layout.scheduleScale).toBeCloseTo(1.045896292, 6);
    expect(layout.characterWidth).toBeCloseTo(576, 6);
    expect(layout.characterHeight).toBeCloseTo(888.289157, 6);
    expect(layout.characterRightInset).toBeCloseTo(-112.192771084337, 6);
    expect(firstVisibleCharacterPixel).toBeCloseTo(
      layout.scheduleViewportWidth + SCHEDULE_CHARACTER_GAP,
      6,
    );
  });
});
