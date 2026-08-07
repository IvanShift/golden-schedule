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
