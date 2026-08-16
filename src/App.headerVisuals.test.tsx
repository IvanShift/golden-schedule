// @vitest-environment happy-dom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabaseClient', () => ({
  supabase: null,
}));

import { App } from './App';

class TestResizeObserver implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe('header visual controls', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    globalThis.ResizeObserver = TestResizeObserver;
    localStorage.clear();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders the Mora as a monochrome outline coin', () => {
    const icon = container.querySelector<SVGElement>('.mora-icon');

    expect(icon).not.toBeNull();
    expect(icon?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(icon?.getAttribute('fill')).toBe('none');
    expect(icon?.getAttribute('stroke')).toBe('currentColor');
    expect(icon?.querySelectorAll('circle')).toHaveLength(1);
    expect(icon?.querySelectorAll('path')).toHaveLength(1);
    expect(icon?.querySelector('defs, radialGradient, linearGradient, stop')).toBeNull();
  });

  it('reports whether price display is pressed while preserving its label behavior', async () => {
    const priceToggle = container.querySelector<HTMLButtonElement>('.price-toggle-button');

    expect(priceToggle?.getAttribute('aria-label')).toBe('Показать цены');
    expect(priceToggle?.getAttribute('aria-pressed')).toBe('false');

    await act(async () => priceToggle?.click());

    expect(priceToggle?.getAttribute('aria-label')).toBe('Скрыть цены');
    expect(priceToggle?.getAttribute('aria-pressed')).toBe('true');
  });
});
