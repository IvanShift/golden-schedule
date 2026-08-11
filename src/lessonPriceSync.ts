import type { Lesson, Student, Subject } from './types';

function padTimePart(value: number) {
  return String(value).padStart(2, '0');
}

function getLocalMinuteKey(now: Date) {
  return `${now.getFullYear()}-${padTimePart(now.getMonth() + 1)}-${padTimePart(now.getDate())}`
    + `T${padTimePart(now.getHours())}:${padTimePart(now.getMinutes())}`;
}

function formatStudentName(student: Student) {
  return [student.firstName.trim(), student.lastName.trim()].filter(Boolean).join(' ');
}

export function isLessonUpcoming(
  lesson: Pick<Lesson, 'date' | 'time'>,
  now = new Date(),
) {
  return `${lesson.date}T${lesson.time}` > getLocalMinuteKey(now);
}

export function getStudentBasePriceKopecks(
  students: Student[],
  subject: Subject,
  studentName: string,
) {
  const student = students.find(
    (candidate) => candidate.subject === subject && formatStudentName(candidate) === studentName,
  );
  if (!student) {
    return undefined;
  }

  const price = Number(student.pricePerLesson);
  if (!Number.isFinite(price) || !Number.isInteger(price) || price < 0) {
    return undefined;
  }

  return price * 100;
}

export function synchronizeUpcomingLessonPrice(
  lesson: Lesson,
  students: Student[],
  now = new Date(),
) {
  if (!isLessonUpcoming(lesson, now)) {
    return lesson;
  }

  const currentPrice = getStudentBasePriceKopecks(
    students,
    lesson.subject,
    lesson.student,
  );
  if (currentPrice === undefined || currentPrice === lesson.basePriceKopecks) {
    return lesson;
  }

  return { ...lesson, basePriceKopecks: currentPrice };
}

export function collectFutureLessonPriceUpdates(
  lessons: Lesson[],
  students: Student[],
  now = new Date(),
) {
  return lessons.flatMap((lesson) => {
    const synchronizedLesson = synchronizeUpcomingLessonPrice(lesson, students, now);
    return synchronizedLesson === lesson ? [] : [synchronizedLesson];
  });
}
