// @vitest-environment happy-dom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabaseClient', () => ({
  supabase: null,
}));

import { App } from './App';

describe('student lesson price inputs', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });

    const openStudentsButton = container.querySelector<HTMLButtonElement>('.topbar .icon-button[title="Адепты"]');
    expect(openStudentsButton).not.toBeNull();

    await act(async () => {
      openStudentsButton?.click();
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it('allows a lesson price of 325 for new and existing students', () => {
    const priceInputs = Array.from(document.body.querySelectorAll<HTMLInputElement>('input[type="number"]'));
    expect(priceInputs.length).toBeGreaterThan(1);

    for (const priceInput of priceInputs) {
      priceInput.value = '325';
      expect(priceInput.validity.stepMismatch).toBe(false);
    }
  });
});
