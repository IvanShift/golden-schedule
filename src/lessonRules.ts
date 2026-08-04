import type { Lesson } from './types';

export const SCHEDULE_END_MINUTES = 21 * 60;

type LessonInterval = Pick<Lesson, 'id' | 'date' | 'time' | 'durationMinutes'>;

export type LessonConflict = {
  candidateId: string;
  date: string;
  time: string;
  conflictingLessonId: string;
  conflictingTime: string;
};

function timeToMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function getLessonEndTime(lesson: Pick<Lesson, 'time' | 'durationMinutes'>) {
  return minutesToTime(timeToMinutes(lesson.time) + lesson.durationMinutes);
}

export function isLessonWithinSchedule(lesson: Pick<Lesson, 'time' | 'durationMinutes'>) {
  return timeToMinutes(lesson.time) + lesson.durationMinutes <= SCHEDULE_END_MINUTES;
}

export function doLessonsOverlap(first: LessonInterval, second: LessonInterval) {
  if (first.date !== second.date) return false;
  const firstStart = timeToMinutes(first.time);
  const secondStart = timeToMinutes(second.time);
  return firstStart < secondStart + second.durationMinutes && secondStart < firstStart + first.durationMinutes;
}

export function findLessonConflicts(candidates: LessonInterval[], existingLessons: LessonInterval[]): LessonConflict[] {
  return candidates.flatMap((candidate) =>
    existingLessons
      .filter((existing) => existing.id !== candidate.id && doLessonsOverlap(candidate, existing))
      .map((existing) => ({
        candidateId: candidate.id,
        date: candidate.date,
        time: candidate.time,
        conflictingLessonId: existing.id,
        conflictingTime: existing.time,
      })),
  );
}

export function getLessonTotalPriceKopecks(lesson: Pick<Lesson, 'basePriceKopecks' | 'durationMinutes'>) {
  const totalPriceKopecks = (lesson.basePriceKopecks * lesson.durationMinutes) / 60;
  if (!Number.isInteger(totalPriceKopecks)) {
    throw new RangeError('Lesson total price must be a whole number of kopecks.');
  }
  return totalPriceKopecks;
}

export function formatPriceKopecks(priceKopecks: number) {
  const hasKopecks = priceKopecks % 100 !== 0;
  const priceFormatter = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: hasKopecks ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${priceFormatter.format(priceKopecks / 100)} моры`;
}
