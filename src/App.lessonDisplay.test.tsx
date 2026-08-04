// @vitest-environment happy-dom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Lesson, Student } from './types';

const storageMocks = vi.hoisted(() => ({
  loadLessons: vi.fn(),
  loadStudents: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({
  supabase: null,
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

import { App } from './App';

function lesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: 'lesson-1',
    student: 'Анна',
    subject: 'english',
    date: '2026-08-10',
    time: '09:00',
    durationMinutes: 60,
    basePriceKopecks: 32_500,
    note: '',
    ...overrides,
  };
}

const students: Student[] = [
  {
    id: 'student-anna',
    firstName: 'Анна',
    lastName: '',
    subject: 'english',
    pricePerLesson: 999,
  },
];

describe('lesson duration and price display', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    storageMocks.loadLessons.mockReset().mockResolvedValue([
      lesson({ id: 'hour', time: '10:00', durationMinutes: 60, basePriceKopecks: 32_500 }),
      lesson({ id: 'long', time: '12:30', durationMinutes: 90, basePriceKopecks: 32_500 }),
    ]);
    storageMocks.loadStudents.mockReset().mockResolvedValue(students);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it('renders lesson duration, interval, snapshot price, and the weekly snapshot total', async () => {
    await act(async () => {
      root.render(<App />);
    });

    const showPricesButton = container.querySelector<HTMLButtonElement>('[aria-label="Показать цены"]');
    expect(showPricesButton).not.toBeNull();
    await act(async () => {
      showPricesButton?.click();
    });

    const hourCard = container.querySelector<HTMLElement>('[data-lesson-id="hour"]');
    expect(hourCard?.style.getPropertyValue('--lesson-height')).toBe('100%');

    const longCard = container.querySelector<HTMLElement>('[data-lesson-id="long"]');
    expect(longCard?.style.getPropertyValue('--lesson-height')).toBe('150%');
    expect(longCard?.textContent).toContain('12:30–14:00');
    expect(longCard?.textContent).toContain('487,50 моры');
    expect(container.querySelector('.week-summary')?.textContent).toContain('812,50 моры');
  });
});
