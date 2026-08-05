import { describe, expect, it } from 'vitest';
import {
  calculateDesktopWorkspaceLayout,
  calculateWorkspaceScale,
  isDesktopWorkspace,
} from './workspaceScale';

describe('desktop workspace scale', () => {
  it.each([
    [1920, 1080, 1],
    [1366, 768, 768 / 1080],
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
