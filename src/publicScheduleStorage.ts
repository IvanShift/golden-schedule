import type { LessonDurationMinutes, Subject } from './types';
import { supabase } from './supabaseClient';

export type PublicLesson = {
  studentLabel: string;
  subject: Subject;
  date: string;
  time: string;
  durationMinutes: LessonDurationMinutes;
};

export class PublicScheduleUnavailableError extends Error {}
export class PublicScheduleLoadError extends Error {}

type PublicLessonRow = {
  student_label: string;
  subject: Subject;
  lesson_date: string;
  lesson_time: string;
  duration_minutes: LessonDurationMinutes;
};

export async function loadPublicScheduleWeek(token: string, weekStart: string): Promise<PublicLesson[]> {
  if (!supabase) {
    throw new PublicScheduleLoadError('Не удалось загрузить расписание');
  }

  let result;
  try {
    result = await supabase.rpc('get_public_schedule_week', {
      p_token: token,
      p_week_start: weekStart,
    });
  } catch {
    throw new PublicScheduleLoadError('Не удалось загрузить расписание');
  }

  const { data, error } = result;

  if (error) {
    if (String(error.message).includes('public_schedule_unavailable')) {
      throw new PublicScheduleUnavailableError('Ссылка больше не действует');
    }
    throw new PublicScheduleLoadError('Не удалось загрузить расписание');
  }

  return ((data ?? []) as PublicLessonRow[]).map((row) => ({
    studentLabel: row.student_label,
    subject: row.subject,
    date: row.lesson_date,
    time: row.lesson_time.slice(0, 5),
    durationMinutes: row.duration_minutes,
  }));
}
