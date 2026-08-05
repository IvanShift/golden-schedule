import { describe, expect, it } from 'vitest';
import {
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
