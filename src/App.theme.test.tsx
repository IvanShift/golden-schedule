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
