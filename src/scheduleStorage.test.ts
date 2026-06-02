import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Student } from './types';

const supabaseMocks = vi.hoisted(() => ({
  from: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({
  supabase: {
    from: supabaseMocks.from,
  },
}));

import { loadStudents, removeStudent, saveStudent } from './scheduleStorage';

const student: Student = {
  id: 'student-1',
  firstName: 'Test',
  lastName: 'Student',
  subject: 'english',
  pricePerLesson: 1200,
};

function stubLocalStorage() {
  vi.stubGlobal('localStorage', {
    clear: vi.fn(),
    getItem: vi.fn(() => null),
    removeItem: vi.fn(),
    setItem: vi.fn(),
  });
}

describe('scheduleStorage online student operations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubLocalStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reports Supabase student load errors instead of showing local fallback data', async () => {
    const loadError = new Error('load failed');
    const query = {
      data: null,
      error: loadError,
      order: vi.fn(() => query),
      select: vi.fn(() => query),
    };

    supabaseMocks.from.mockReturnValue(query);

    await expect(loadStudents()).rejects.toThrow('load failed');
  });

  it('reports Supabase student save errors instead of writing only to localStorage', async () => {
    const saveError = new Error('save failed');
    const single = vi.fn().mockResolvedValue({ data: null, error: saveError });
    const select = vi.fn(() => ({ single }));
    const upsert = vi.fn(() => ({ select }));

    supabaseMocks.from.mockReturnValue({ upsert });

    await expect(saveStudent(student)).rejects.toThrow('save failed');
    expect(localStorage.setItem).not.toHaveBeenCalled();
  });

  it('reports Supabase student delete errors instead of deleting only from localStorage', async () => {
    const deleteError = new Error('delete failed');
    const eq = vi.fn().mockResolvedValue({ error: deleteError });
    const deleteFrom = vi.fn(() => ({ eq }));

    supabaseMocks.from.mockReturnValue({ delete: deleteFrom });

    await expect(removeStudent(student.id)).rejects.toThrow('delete failed');
    expect(localStorage.setItem).not.toHaveBeenCalled();
  });
});
