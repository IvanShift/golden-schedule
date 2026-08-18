import { beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMocks = vi.hoisted(() => ({
  rpc: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({
  supabase: {
    rpc: supabaseMocks.rpc,
  },
}));

import {
  loadPublicScheduleWeek,
  PublicScheduleLoadError,
  PublicScheduleUnavailableError,
} from './publicScheduleStorage';

const token = '123e4567-e89b-42d3-a456-426614174000';
const weekStart = '2026-08-24';

describe('public schedule storage', () => {
  beforeEach(() => {
    supabaseMocks.rpc.mockReset();
  });

  it('loads only the sanitized public lesson fields through the public RPC', async () => {
    supabaseMocks.rpc.mockResolvedValue({
      data: [{
        student_label: 'Катя 1',
        subject: 'physics',
        lesson_date: weekStart,
        lesson_time: '16:00:00',
        duration_minutes: 90,
      }],
      error: null,
    });

    await expect(loadPublicScheduleWeek(token, weekStart)).resolves.toEqual([{
      studentLabel: 'Катя 1',
      subject: 'physics',
      date: weekStart,
      time: '16:00',
      durationMinutes: 90,
    }]);
    expect(supabaseMocks.rpc).toHaveBeenCalledWith('get_public_schedule_week', {
      p_token: token,
      p_week_start: weekStart,
    });
  });

  it('turns an unavailable public link error into the unavailable error', async () => {
    supabaseMocks.rpc.mockResolvedValue({
      data: null,
      error: { message: 'public_schedule_unavailable' },
    });

    await expect(loadPublicScheduleWeek(token, weekStart)).rejects.toBeInstanceOf(PublicScheduleUnavailableError);
  });

  it('hides backend messages behind the public load error', async () => {
    supabaseMocks.rpc.mockResolvedValue({
      data: null,
      error: { message: 'database connection details' },
    });

    await expect(loadPublicScheduleWeek(token, weekStart)).rejects.toEqual(
      new PublicScheduleLoadError('Не удалось загрузить расписание'),
    );
  });

  it('hides rejected RPC transport errors behind the public load error', async () => {
    supabaseMocks.rpc.mockRejectedValue(new Error('raw transport secret'));

    const error = await loadPublicScheduleWeek(token, weekStart).catch((caughtError: unknown) => caughtError);

    expect(error).toBeInstanceOf(PublicScheduleLoadError);
    expect((error as Error).message).toBe('Не удалось загрузить расписание');
    expect((error as Error).message).not.toContain('raw transport secret');
  });

  it('keeps an out-of-range week recoverable instead of reporting a dead link', async () => {
    supabaseMocks.rpc.mockResolvedValue({
      data: null,
      error: { message: 'public_schedule_week_out_of_range' },
    });

    const error = await loadPublicScheduleWeek(token, weekStart).catch((caughtError: unknown) => caughtError);

    expect(error).toBeInstanceOf(PublicScheduleLoadError);
    expect(error).not.toBeInstanceOf(PublicScheduleUnavailableError);
  });
});
