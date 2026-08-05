import { describe, expect, it } from 'vitest';
import {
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
  it('fills the width left by a viewport-height character at 2048x1080', () => {
    const layout = calculateDesktopWorkspaceLayout(2048, 1080);

    expect(layout.characterWidth).toBeCloseTo(502.166025, 6);
    expect(layout.characterHeight).toBeCloseTo(1056, 6);
    expect(layout.scheduleWidth).toBeCloseTo(1513.833975, 6);
    expect(layout.scheduleScale).toBeCloseTo(1.045465452, 6);
    expect(layout.scheduleHeight).toBeCloseTo(1129.102688, 6);
  });

  it('fills the width left by a viewport-height character at 1366x768', () => {
    const layout = calculateDesktopWorkspaceLayout(1366, 768);

    expect(layout.characterWidth).toBeCloseTo(353.798791, 6);
    expect(layout.characterHeight).toBeCloseTo(744, 6);
    expect(layout.scheduleWidth).toBeCloseTo(980.201209, 6);
    expect(layout.scheduleScale).toBeCloseTo(0.676934537, 6);
    expect(layout.scheduleHeight).toBeCloseTo(731.0893, 6);
  });

  it('caps the character at 42 percent on a narrow tall desktop', () => {
    const layout = calculateDesktopWorkspaceLayout(901, 1080);

    expect(layout.characterWidth).toBeCloseTo(378.42, 6);
    expect(layout.characterHeight).toBeCloseTo(795.775699, 6);
    expect(layout.scheduleWidth).toBeCloseTo(490.58, 6);
    expect(layout.scheduleScale).toBeCloseTo(0.338798343, 6);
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
  it('keeps normalized schedule geometry and inversely sizes the character at 125 percent zoom', () => {
    const layout = calculateZoomAwareWorkspaceLayout(1536, 864, 1.25, 1);

    expect(layout.relativeZoom).toBe(1.25);
    expect(layout.scheduleScale).toBeCloseTo(0.957067662, 6);
    expect(layout.scheduleWidth).toBeCloseTo(1385.833975, 6);
    expect(layout.scheduleViewportWidth).toBeCloseTo(1108.66718, 6);
    expect(layout.characterWidth).toBeCloseTo(401.73282, 6);
    expect(layout.characterHeight).toBeCloseTo(844.8, 6);
    expect(layout.characterRightInset).toBeCloseTo(12.8, 6);
  });

  it('uses the existing adaptive geometry when pixel ratio is unchanged', () => {
    const layout = calculateZoomAwareWorkspaceLayout(1600, 1080, 1, 1);

    expect(layout.relativeZoom).toBe(1);
    expect(layout.scheduleScale).toBeCloseTo(0.736073187, 6);
    expect(layout.scheduleViewportWidth).toBeCloseTo(layout.scheduleWidth, 6);
    expect(layout.characterRightInset).toBe(16);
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
    expect(layout.characterRightInset).toBe(16);
  });
});
