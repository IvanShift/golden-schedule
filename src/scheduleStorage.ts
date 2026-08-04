import type { Lesson, Student, Subject } from './types';
import { supabase } from './supabaseClient';

const STORAGE_KEY = 'tutor-scheduler-lessons-v1';
const STUDENTS_STORAGE_KEY = 'tutor-scheduler-students-v1';

type LessonRow = {
  id: string;
  student: string;
  subject: Subject;
  lesson_date: string;
  lesson_time: string;
  duration_minutes?: number | null;
  base_price_kopecks?: number | null;
  note: string | null;
};

const LESSON_SELECT = 'id, student, subject, lesson_date, lesson_time, duration_minutes, base_price_kopecks, note';

type StudentRow = {
  id: string;
  first_name: string;
  last_name: string | null;
  subject: Subject;
  price_per_lesson?: number | null;
};

export const scheduleStorageMode = supabase ? 'online' : 'local';

export const INITIAL_STUDENTS: Student[] = ([
  { id: 'student-1', firstName: 'Ярослав', lastName: '', subject: 'english' },
  { id: 'student-2', firstName: 'Маша', lastName: '', subject: 'english' },
  { id: 'student-3', firstName: 'Даша', lastName: '', subject: 'english' },
  { id: 'student-4', firstName: 'Артём', lastName: '', subject: 'physics' },
  { id: 'student-5', firstName: 'Катя', lastName: '1', subject: 'physics' },
  { id: 'student-6', firstName: 'Катя', lastName: '2', subject: 'physics' },
  { id: 'student-7', firstName: 'Миша', lastName: '', subject: 'physics' },
  { id: 'student-8', firstName: 'Соня', lastName: '', subject: 'physics' },
] as Array<Omit<Student, 'pricePerLesson'>>).map((student) => ({ ...student, pricePerLesson: 0 }));

export const INITIAL_LESSONS: Lesson[] = [
  {
    id: 'sample-1',
    student: 'Маша',
    subject: 'english',
    date: getTodayIso(),
    time: '10:00',
    durationMinutes: 60,
    basePriceKopecks: 0,
    note: 'Повторить Past Simple',
  },
  {
    id: 'sample-2',
    student: 'Илья',
    subject: 'physics',
    date: addDays(getTodayIso(), 1),
    time: '16:00',
    durationMinutes: 60,
    basePriceKopecks: 0,
    note: 'Задачи на силу трения',
  },
];

export function getTodayIso() {
  return toIsoDate(new Date());
}

export function toIsoDate(date: Date) {
  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return offsetDate.toISOString().slice(0, 10);
}

export function addDays(isoDate: string, amount: number) {
  const date = new Date(`${isoDate}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return toIsoDate(date);
}

export async function loadStudents(): Promise<Student[]> {
  if (!supabase) {
    return readLocalStudents();
  }

  const { data, error } = await supabase
    .from('students')
    .select('id, first_name, last_name, subject, price_per_lesson')
    .order('subject', { ascending: true })
    .order('first_name', { ascending: true })
    .order('last_name', { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []).map(rowToStudent);
}

export async function saveStudent(student: Student): Promise<Student> {
  if (!supabase) {
    const students = readLocalStudents();
    const nextStudents = sortStudents([
      ...students.filter((item) => item.id !== student.id),
      student,
    ]);
    writeLocalStudents(nextStudents);
    return student;
  }

  const { data, error } = await supabase
    .from('students')
    .upsert(studentToRow(student), { onConflict: 'id' })
    .select('id, first_name, last_name, subject, price_per_lesson')
    .single();

  if (error) {
    throw error;
  }

  return rowToStudent(data);
}

export async function removeStudent(studentId: string): Promise<void> {
  if (!supabase) {
    writeLocalStudents(readLocalStudents().filter((student) => student.id !== studentId));
    return;
  }

  const { error } = await supabase.from('students').delete().eq('id', studentId);

  if (error) {
    throw error;
  }
}

export async function loadLessons(): Promise<Lesson[]> {
  if (!supabase) {
    return readLocalLessons();
  }

  const { data, error } = await supabase
    .from('lessons')
    .select(LESSON_SELECT)
    .order('lesson_date', { ascending: true })
    .order('lesson_time', { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []).map(rowToLesson);
}

export async function saveLesson(lesson: Lesson): Promise<Lesson> {
  const lessonToSave = normalizeLesson(lesson);

  if (!supabase) {
    const lessons = readLocalLessons();
    const nextLessons = sortLessons([
      ...lessons.filter((item) => item.id !== lessonToSave.id),
      lessonToSave,
    ]);
    writeLocalLessons(nextLessons);
    return lessonToSave;
  }

  const { data, error } = await supabase
    .from('lessons')
    .upsert(lessonToRow(lessonToSave), { onConflict: 'id' })
    .select(LESSON_SELECT)
    .single();

  if (error) {
    throw error;
  }

  return rowToLesson(data);
}

export async function saveLessons(lessonsToSave: Lesson[]): Promise<Lesson[]> {
  const normalizedLessons = lessonsToSave.map(normalizeLesson);

  if (!supabase) {
    const lessons = readLocalLessons();
    const ids = new Set(normalizedLessons.map((lesson) => lesson.id));
    const nextLessons = sortLessons([
      ...lessons.filter((lesson) => !ids.has(lesson.id)),
      ...normalizedLessons,
    ]);
    writeLocalLessons(nextLessons);
    return normalizedLessons;
  }

  const { data, error } = await supabase
    .from('lessons')
    .upsert(normalizedLessons.map(lessonToRow), { onConflict: 'id' })
    .select(LESSON_SELECT);

  if (error) {
    throw error;
  }

  return (data ?? []).map(rowToLesson);
}

export async function removeLesson(lessonId: string): Promise<void> {
  await removeLessons([lessonId]);
}

export async function removeLessons(lessonIds: string[]): Promise<void> {
  const uniqueLessonIds = [...new Set(lessonIds)];

  if (!uniqueLessonIds.length) {
    return;
  }

  if (!supabase) {
    const lessonIdsToRemove = new Set(uniqueLessonIds);
    writeLocalLessons(readLocalLessons().filter((lesson) => !lessonIdsToRemove.has(lesson.id)));
    return;
  }

  const { error } = await supabase.from('lessons').delete().in('id', uniqueLessonIds);

  if (error) {
    throw error;
  }
}

function readLocalLessons() {
  let normalizedLessons: Lesson[];
  let needsMigration = false;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      return INITIAL_LESSONS;
    }

    const students = readLocalStudents();
    normalizedLessons = (JSON.parse(stored) as Array<Partial<Lesson>>).map((storedLesson) => {
      const matchedStudent = students.find((student) =>
        student.subject === storedLesson.subject && formatStudentName(student) === storedLesson.student,
      );
      const hasStoredPrice = Object.prototype.hasOwnProperty.call(storedLesson, 'basePriceKopecks');

      const normalizedLesson = normalizeLesson({
        ...storedLesson,
        durationMinutes: storedLesson.durationMinutes as Lesson['durationMinutes'],
        basePriceKopecks: hasStoredPrice
          ? storedLesson.basePriceKopecks as number
          : (matchedStudent?.pricePerLesson ?? 0) * 100,
      } as Lesson);

      if (
        storedLesson.durationMinutes !== normalizedLesson.durationMinutes
        || storedLesson.basePriceKopecks !== normalizedLesson.basePriceKopecks
      ) {
        needsMigration = true;
      }

      return normalizedLesson;
    });
  } catch {
    return INITIAL_LESSONS;
  }

  if (needsMigration) {
    writeLocalLessons(normalizedLessons);
  }

  return normalizedLessons;
}

function writeLocalLessons(lessons: Lesson[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sortLessons(lessons.map(normalizeLesson))));
}

function readLocalStudents() {
  try {
    const stored = localStorage.getItem(STUDENTS_STORAGE_KEY);
    return stored ? (JSON.parse(stored) as Student[]).map(normalizeStudent) : INITIAL_STUDENTS;
  } catch {
    return INITIAL_STUDENTS;
  }
}

function writeLocalStudents(students: Student[]) {
  localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(sortStudents(students)));
}

function lessonToRow(lesson: Lesson) {
  const normalizedLesson = normalizeLesson(lesson);

  return {
    id: normalizedLesson.id,
    student: normalizedLesson.student,
    subject: normalizedLesson.subject,
    lesson_date: normalizedLesson.date,
    lesson_time: normalizedLesson.time,
    duration_minutes: normalizedLesson.durationMinutes,
    base_price_kopecks: normalizedLesson.basePriceKopecks,
    note: normalizedLesson.note,
  };
}

function studentToRow(student: Student) {
  return {
    id: student.id,
    first_name: student.firstName,
    last_name: student.lastName,
    subject: student.subject,
    price_per_lesson: student.pricePerLesson,
  };
}

function rowToLesson(row: LessonRow): Lesson {
  return normalizeLesson({
    id: row.id,
    student: row.student,
    subject: row.subject,
    date: row.lesson_date,
    time: row.lesson_time.slice(0, 5),
    durationMinutes: row.duration_minutes as Lesson['durationMinutes'],
    basePriceKopecks: row.base_price_kopecks as number,
    note: row.note ?? '',
  });
}

function normalizeLesson(lesson: Lesson): Lesson {
  const durationMinutes = lesson.durationMinutes === 90 ? 90 : 60;
  const price = Number(lesson.basePriceKopecks);
  const totalPriceKopecks = (price * durationMinutes) / 60;
  const hasRepresentablePrice =
    Number.isSafeInteger(price)
    && price >= 0
    && Number.isSafeInteger(totalPriceKopecks);

  return {
    ...lesson,
    durationMinutes,
    basePriceKopecks: hasRepresentablePrice ? price : 0,
  };
}

function rowToStudent(row: StudentRow): Student {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name ?? '',
    subject: row.subject,
    pricePerLesson: normalizePrice(row.price_per_lesson),
  };
}

function normalizeStudent(student: Student): Student {
  return {
    ...student,
    pricePerLesson: normalizePrice(student.pricePerLesson),
  };
}

function normalizePrice(price: unknown) {
  const normalizedPrice = Number(price);
  return Number.isFinite(normalizedPrice) && normalizedPrice > 0 ? Math.round(normalizedPrice) : 0;
}

function sortLessons(lessons: Lesson[]) {
  return [...lessons].sort((first, second) => `${first.date}${first.time}`.localeCompare(`${second.date}${second.time}`));
}

function sortStudents(students: Student[]) {
  return [...students].sort((first, second) => {
    const subjectOrder = first.subject.localeCompare(second.subject);
    if (subjectOrder !== 0) {
      return subjectOrder;
    }

    return formatStudentName(first).localeCompare(formatStudentName(second), 'ru');
  });
}

function formatStudentName(student: Student) {
  return [student.firstName, student.lastName].filter(Boolean).join(' ');
}
