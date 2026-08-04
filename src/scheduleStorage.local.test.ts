import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('./supabaseClient', () => ({ supabase: null }));

import { loadLessons, saveLesson } from './scheduleStorage';

const LESSONS_KEY = 'tutor-scheduler-lessons-v1';
const STUDENTS_KEY = 'tutor-scheduler-students-v1';

function installLocalStorage(entries: Record<string, string>) {
  const storage = new Map(Object.entries(entries));
  vi.stubGlobal('localStorage', {
    clear: vi.fn(() => storage.clear()),
    getItem: vi.fn((key: string) => storage.get(key) ?? null),
    removeItem: vi.fn((key: string) => storage.delete(key)),
    setItem: vi.fn((key: string, value: string) => storage.set(key, value)),
  });
}

beforeEach(() => {
  installLocalStorage({
    [STUDENTS_KEY]: JSON.stringify([{
      id: 'legacy-student', firstName: 'Маша', lastName: '', subject: 'english', pricePerLesson: 325,
    }]),
    [LESSONS_KEY]: JSON.stringify([{
      id: 'legacy-lesson', student: 'Маша', subject: 'english', date: '2026-08-10', time: '15:30', note: '',
    }]),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it('normalizes legacy local lessons using the matching student tariff', async () => {
  await expect(loadLessons()).resolves.toEqual([
    expect.objectContaining({
      id: 'legacy-lesson',
      durationMinutes: 60,
      basePriceKopecks: 32_500,
    }),
  ]);
});

it('keeps a zero fixed-price snapshot instead of replacing it with the current tariff', async () => {
  localStorage.getItem.mockImplementation((key: string) => {
    if (key === LESSONS_KEY) {
      return JSON.stringify([{
        id: 'zero-price', student: 'Маша', subject: 'english', date: '2026-08-10', time: '15:30',
        durationMinutes: 60, basePriceKopecks: 0, note: '',
      }]);
    }
    if (key === STUDENTS_KEY) {
      return JSON.stringify([{
        id: 'legacy-student', firstName: 'Маша', lastName: '', subject: 'english', pricePerLesson: 325,
      }]);
    }
    return null;
  });

  await expect(loadLessons()).resolves.toEqual([
    expect.objectContaining({ id: 'zero-price', basePriceKopecks: 0 }),
  ]);
});

it('keeps a different local lesson that shares the edited lesson slot', async () => {
  localStorage.getItem.mockImplementation((key: string) => {
    if (key === LESSONS_KEY) {
      return JSON.stringify([
        { id: 'keep-me', student: 'Даша', subject: 'english', date: '2026-08-10', time: '15:30', durationMinutes: 60, basePriceKopecks: 10_000, note: '' },
      ]);
    }
    return null;
  });

  await saveLesson({
    id: 'edited', student: 'Маша', subject: 'english', date: '2026-08-10', time: '15:30',
    durationMinutes: 60, basePriceKopecks: 32_500, note: '',
  });

  const persisted = JSON.parse(localStorage.setItem.mock.calls[0][1]);
  expect(persisted).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'keep-me' }),
    expect.objectContaining({ id: 'edited' }),
  ]));
});
