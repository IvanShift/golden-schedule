import { type CSSProperties, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, KeyRound, LogOut, Plus, RefreshCw, Save, Sparkles, Trash2, UserPlus, Users, X } from 'lucide-react';
import type { DraftLesson, DraftStudent, Lesson, Student, Subject } from './types';
import { CHARACTER_ARTWORK } from './characterArtwork';
import {
  addDays,
  getTodayIso,
  loadLessons,
  loadStudents,
  removeLesson,
  removeLessons,
  removeStudent,
  saveLessons,
  saveStudent as saveStudentToStorage,
  scheduleStorageMode,
} from './scheduleStorage';
import { supabase } from './supabaseClient';
import { canEdit, loadCurrentAccessLevel, type AccessLevel } from './accessControl';
import { findLessonConflicts, formatPriceKopecks, getLessonEndTime, getLessonTotalPriceKopecks, isLessonWithinSchedule } from './lessonRules';
import {
  collectFutureLessonPriceUpdates,
  getStudentBasePriceKopecks,
  synchronizeUpcomingLessonPrice,
} from './lessonPriceSync';
import { WorkspaceFrame } from './WorkspaceFrame';
import { ThemeToggle } from './ThemeToggle';
import {
  applyTheme,
  DEFAULT_THEME,
  getNextTheme,
  persistTheme,
  type Theme,
} from './theme';

const dayFormatter = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });
const dateFormatter = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit' });
const conflictDateFormatter = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
const fullDateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const DISPLAY_HOURS = Array.from({ length: 12 }, (_, index) => index + 9);
const HOUR_OPTIONS = DISPLAY_HOURS.map((hour) => String(hour).padStart(2, '0'));
const MINUTE_OPTIONS = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0'));
const WEEKLY_SERIES_LENGTH = 26;
const SUBJECT_LABELS: Record<Subject, string> = {
  english: 'Английский',
  physics: 'Физика',
};

type LessonRepeatMode = 'single' | 'weekly';

function startOfWeek(isoDate: string) {
  const date = new Date(`${isoDate}T12:00:00`);
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  return date.toISOString().slice(0, 10);
}

function getWeekDays(weekStart: string) {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
}

function toHourTime(hour: number) {
  return `${String(hour).padStart(2, '0')}:00`;
}

function getHourSlotTime(time: string) {
  return toHourTime(Number(time.slice(0, 2)));
}

function getTimeHour(time: string) {
  return time.slice(0, 2);
}

function getTimeMinutes(time: string) {
  return time.slice(3, 5);
}

function getMinuteOffset(time: string) {
  return Number(getTimeMinutes(time));
}

function getMinuteOptions(time: string) {
  const currentMinutes = getTimeMinutes(time);
  return MINUTE_OPTIONS.includes(currentMinutes)
    ? MINUTE_OPTIONS
    : [...MINUTE_OPTIONS, currentMinutes].sort((first, second) => Number(first) - Number(second));
}

function composeTime(hour: string, minutes: string) {
  return `${hour}:${minutes}`;
}

function createEmptyLesson(date: string, time: string): DraftLesson {
  return {
    student: '',
    subject: 'english',
    date,
    time,
    durationMinutes: 60,
    basePriceKopecks: 0,
    note: '',
  };
}

function createEmptyStudent(): DraftStudent {
  return {
    firstName: '',
    lastName: '',
    subject: 'english',
    pricePerLesson: 0,
  };
}

function formatStudentName(student: Student | DraftStudent) {
  return [student.firstName.trim(), student.lastName.trim()].filter(Boolean).join(' ');
}

function getStudentLessonKey(subject: Subject, studentName: string) {
  return `${subject}:${studentName.toLocaleLowerCase('ru')}`;
}

function normalizePrice(price: unknown) {
  const normalizedPrice = Number(price);
  return Number.isFinite(normalizedPrice) && normalizedPrice > 0 ? Math.round(normalizedPrice) : 0;
}

function getLessonPersistenceError(error: unknown, fallback: string) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
        ? error.message
        : String(error);

  if (message.includes('lesson_out_of_bounds')) {
    return 'Урок должен закончиться не позднее 21:00.';
  }

  if (message.includes('lesson_time_conflict')) {
    return 'В это время уже есть другой урок.';
  }

  return fallback;
}

function sortLessons(lessons: Lesson[]) {
  return [...lessons].sort((first, second) => `${first.date}${first.time}`.localeCompare(`${second.date}${second.time}`));
}

function mergeLessonUpdates(currentLessons: Lesson[], updates: Lesson[]) {
  const updatesById = new Map(updates.map((lesson) => [lesson.id, lesson]));
  return sortLessons(currentLessons.map((lesson) => updatesById.get(lesson.id) ?? lesson));
}

function getDayOfWeek(isoDate: string) {
  return new Date(`${isoDate}T12:00:00`).getDay();
}

function isSameFutureWeeklyLesson(lesson: Lesson, targetLesson: Lesson) {
  return (
    lesson.date >= targetLesson.date &&
    lesson.time === targetLesson.time &&
    lesson.subject === targetLesson.subject &&
    lesson.student === targetLesson.student &&
    getDayOfWeek(lesson.date) === getDayOfWeek(targetLesson.date)
  );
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

export type AppProps = {
  initialTheme?: Theme;
};

export function App({ initialTheme = DEFAULT_THEME }: AppProps) {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [accessLevel, setAccessLevel] = useState<AccessLevel>('readonly');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(getTodayIso()));
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [priceSyncRevision, setPriceSyncRevision] = useState(0);
  const activeSessionUserId = useRef<string | null>(null);
  const activeAccessLevel = useRef<AccessLevel>('readonly');
  const persistedStudents = useRef<Student[]>([]);
  const mutationAuthorizationGeneration = useRef(0);
  const refreshGeneration = useRef(0);
  const dataMutationGeneration = useRef(0);
  const lessonOperationQueue = useRef(Promise.resolve());
  const studentOperationQueue = useRef(Promise.resolve());
  const lessonLoadGeneration = useRef(0);
  const previousIsEditor = useRef(false);
  const [draft, setDraft] = useState<DraftLesson | null>(null);
  const [lessonRepeatMode, setLessonRepeatMode] = useState<LessonRepeatMode>('single');
  const [studentDraft, setStudentDraft] = useState<DraftStudent>(() => createEmptyStudent());
  const [isStudentManagerOpen, setIsStudentManagerOpen] = useState(false);
  const [showPrices, setShowPrices] = useState(false);
  const [draggedLessonId, setDraggedLessonId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [lessonEditorError, setLessonEditorError] = useState('');
  const isEditor = canEdit(accessLevel);
  const activeCharacter = CHARACTER_ARTWORK[theme];
  const toggleTheme = () => setTheme((currentTheme) => getNextTheme(currentTheme));

  useEffect(() => {
    applyTheme(theme);
    persistTheme(theme);
  }, [theme]);

  function beginRefresh() {
    refreshGeneration.current += 1;
    return refreshGeneration.current;
  }

  function beginDataMutation() {
    dataMutationGeneration.current += 1;
    beginRefresh();
  }

  function updateAccessLevel(nextAccessLevel: AccessLevel) {
    if (canEdit(activeAccessLevel.current) && !canEdit(nextAccessLevel)) {
      mutationAuthorizationGeneration.current += 1;
    }
    activeAccessLevel.current = nextAccessLevel;
    setAccessLevel(nextAccessLevel);
  }

  function captureMutationAuthorization() {
    return {
      generation: mutationAuthorizationGeneration.current,
      sessionUserId: activeSessionUserId.current,
    };
  }

  function isMutationAuthorized(authorization: ReturnType<typeof captureMutationAuthorization>) {
    return authorization.generation === mutationAuthorizationGeneration.current
      && authorization.sessionUserId === activeSessionUserId.current
      && canEdit(activeAccessLevel.current);
  }

  function enqueueLessonOperation<Result>(operation: () => Promise<Result>) {
    const authorization = captureMutationAuthorization();
    const operationAttempt = lessonOperationQueue.current.then(() => (
      isMutationAuthorized(authorization) ? operation() : undefined
    ));
    lessonOperationQueue.current = operationAttempt.then(
      () => undefined,
      () => undefined,
    );
    return operationAttempt;
  }

  function enqueueStudentOperation<Result>(operation: () => Promise<Result>) {
    const authorization = captureMutationAuthorization();
    const operationAttempt = studentOperationQueue.current.then(() => (
      isMutationAuthorized(authorization) ? operation() : undefined
    ));
    studentOperationQueue.current = operationAttempt.then(
      () => undefined,
      () => undefined,
    );
    return operationAttempt;
  }

  async function drainLessonOperations() {
    while (true) {
      const queuedOperations = lessonOperationQueue.current;
      await queuedOperations;

      if (queuedOperations === lessonOperationQueue.current) {
        return;
      }
    }
  }

  async function drainStudentOperations() {
    while (true) {
      const queuedOperations = studentOperationQueue.current;
      await queuedOperations;

      if (queuedOperations === studentOperationQueue.current) {
        return;
      }
    }
  }

  async function refreshLessonsForGeneration(generation: number) {
    const loadGeneration = lessonLoadGeneration.current + 1;
    lessonLoadGeneration.current = loadGeneration;
    setIsLoading(true);
    setStatusMessage('');

    try {
      const loadedLessons = await loadLessons();
      if (generation === refreshGeneration.current) {
        setLessons(sortLessons(loadedLessons));
      }
      return true;
    } catch {
      if (generation === refreshGeneration.current) {
        setStatusMessage('Не удалось загрузить расписание. Проверь Supabase-настройки.');
      }
      return false;
    } finally {
      if (loadGeneration === lessonLoadGeneration.current) {
        setIsLoading(false);
      }
    }
  }

  function refreshLessons() {
    return refreshLessonsForGeneration(beginRefresh());
  }

  function clearPrivateState() {
    beginRefresh();
    dataMutationGeneration.current += 1;
    mutationAuthorizationGeneration.current += 1;
    lessonLoadGeneration.current += 1;
    setPriceSyncRevision(0);
    setIsLoading(false);
    setLessons([]);
    setStudents([]);
    persistedStudents.current = [];
    setDraft(null);
    setIsStudentManagerOpen(false);
    setDraggedLessonId(null);
    activeAccessLevel.current = 'readonly';
    setAccessLevel('readonly');
    setIsSaving(false);
    setStatusMessage('');
  }

  async function refreshStudentsForGeneration(generation: number) {
    try {
      const loadedStudents = await loadStudents();
      if (generation === refreshGeneration.current) {
        const sortedStudents = sortStudents(loadedStudents);
        persistedStudents.current = sortedStudents;
        setStudents(sortedStudents);
      }
      return true;
    } catch {
      if (generation === refreshGeneration.current) {
        setStudents([]);
      }
      return false;
    }
  }

  function refreshStudents() {
    return refreshStudentsForGeneration(beginRefresh());
  }

  useEffect(() => {
    let isMounted = true;

    function setSession(session: { user: { id: string } } | null) {
      const nextUserId = session?.user.id ?? null;
      if (activeSessionUserId.current !== nextUserId) {
        clearPrivateState();
      }

      activeSessionUserId.current = nextUserId;
      setSessionUserId(nextUserId);
      setIsAuthenticated(Boolean(session));
      setIsAuthLoading(false);
    }

    if (!supabase) {
      activeSessionUserId.current = 'local';
      setSessionUserId('local');
      updateAccessLevel('editor');
      setIsAuthenticated(true);
      setIsAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) {
        return;
      }

      setSession(data.session);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => {
      isMounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    if (!sessionUserId) {
      updateAccessLevel('readonly');
      return;
    }

    loadCurrentAccessLevel()
      .then((loadedAccessLevel) => {
        if (isMounted) {
          updateAccessLevel(loadedAccessLevel);
        }
      })
      .catch(() => {
        if (isMounted) {
          updateAccessLevel('readonly');
        }
      });

    return () => {
      isMounted = false;
    };
  }, [sessionUserId]);

  useEffect(() => {
    if (previousIsEditor.current && !isEditor) {
      beginDataMutation();
      setPriceSyncRevision(0);
    }

    previousIsEditor.current = isEditor;
  }, [isEditor]);

  useEffect(() => {
    if (!sessionUserId) {
      return;
    }

    void refreshEverything();

    function refreshOnFocus() {
      if (scheduleStorageMode === 'online') {
        void refreshEverything();
      }
    }

    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, [sessionUserId]);

  useEffect(() => {
    if (!isEditor || priceSyncRevision === 0) {
      return;
    }

    const priceUpdates = collectFutureLessonPriceUpdates(lessons, students);
    if (!priceUpdates.length) {
      return;
    }

    let isCurrent = true;
    const mutationGeneration = dataMutationGeneration.current;
    setLessons((currentLessons) => mergeLessonUpdates(currentLessons, priceUpdates));

    const saveAttempt = enqueueLessonOperation(async () => {
      if (isCurrent && mutationGeneration === dataMutationGeneration.current) {
        await saveLessons(priceUpdates);
      }
    });

    void saveAttempt.catch(() => {
      if (isCurrent && mutationGeneration === dataMutationGeneration.current) {
        setStatusMessage('Не удалось обновить цены будущих уроков. Обнови данные, чтобы повторить попытку.');
      }
    });

    return () => {
      isCurrent = false;
    };
  }, [isEditor, priceSyncRevision]);

  const weekDays = useMemo(() => getWeekDays(weekStart), [weekStart]);
  const currentWeekLabel = `${dateFormatter.format(new Date(`${weekDays[0]}T12:00:00`))} - ${dateFormatter.format(
    new Date(`${weekDays[6]}T12:00:00`),
  )}`;
  const currentWeekLessons = useMemo(() => lessons.filter((lesson) => lesson.date >= weekDays[0] && lesson.date <= weekDays[6]), [lessons, weekDays]);
  const currentWeekLessonsCount = currentWeekLessons.length;
  const currentWeekStudentsCount = useMemo(
    () => new Set(currentWeekLessons.map((lesson) => getStudentLessonKey(lesson.subject, lesson.student))).size,
    [currentWeekLessons],
  );

  const lessonsBySlot = useMemo(() => {
    return lessons.reduce<Record<string, Lesson[]>>((slots, lesson) => {
      const slotKey = `${lesson.date}-${getHourSlotTime(lesson.time)}`;
      slots[slotKey] = [...(slots[slotKey] ?? []), lesson].sort((first, second) => first.time.localeCompare(second.time));
      return slots;
    }, {});
  }, [lessons]);

  const studentsBySubject = useMemo(() => {
    return students.reduce<Record<Subject, Student[]>>(
      (groups, student) => {
        groups[student.subject] = [...groups[student.subject], student];
        return groups;
      },
      { english: [], physics: [] },
    );
  }, [students]);

  const currentWeekLessonsTotalKopecks = useMemo(
    () => currentWeekLessons.reduce((total, lesson) => total + getLessonTotalPriceKopecks(lesson), 0),
    [currentWeekLessons],
  );

  const studentOptions = useMemo(() => {
    if (!draft) {
      return [];
    }

    const subjectStudents = studentsBySubject[draft.subject].map(formatStudentName);
    return draft.student && !subjectStudents.includes(draft.student) ? [draft.student, ...subjectStudents] : subjectStudents;
  }, [draft, studentsBySubject]);

  function openEditor(date: string, time: string) {
    if (!isEditor) {
      return;
    }

    const existingLesson = lessons.find((lesson) => lesson.date === date && lesson.time === time);
    setDraft(existingLesson ?? createEmptyLesson(date, time));
    setLessonRepeatMode('single');
    setLessonEditorError('');
  }

  function closeEditor() {
    setDraft(null);
    setLessonRepeatMode('single');
    setLessonEditorError('');
  }

  function updateDraftSubject(subject: Subject) {
    if (!draft) {
      return;
    }

    setDraft({
      ...draft,
      subject,
      student: '',
      basePriceKopecks: 0,
    });
  }

  function updateDraftStudent(student: string) {
    if (!draft) {
      return;
    }

    setDraft({
      ...draft,
      student,
      basePriceKopecks: getStudentBasePriceKopecks(students, draft.subject, student) ?? 0,
    });
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase) {
      setIsAuthenticated(true);
      setAuthError('');
      setPassword('');
      return;
    }

    setIsAuthSubmitting(true);
    setAuthError('');

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setAuthError('Не удалось войти. Проверь email и пароль.');
    } else {
      setPassword('');
    }

    setIsAuthSubmitting(false);
  }

  async function handleLogout() {
    if (supabase) {
      await supabase.auth.signOut();
    }

    setIsAuthenticated(false);
    clearPrivateState();
  }

  async function refreshEverything() {
    const refreshSessionUserId = activeSessionUserId.current;
    await Promise.all([drainLessonOperations(), drainStudentOperations()]);

    if (refreshSessionUserId !== activeSessionUserId.current) {
      return;
    }

    const generation = beginRefresh();

    const [lessonsLoaded, studentsLoaded] = await Promise.all([
      refreshLessonsForGeneration(generation),
      refreshStudentsForGeneration(generation),
    ]);

    if (generation === refreshGeneration.current && lessonsLoaded && studentsLoaded) {
      setPriceSyncRevision((revision) => revision + 1);
    }
  }

  async function saveLesson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isEditor) {
      return;
    }
    const authorization = captureMutationAuthorization();

    if (!draft || !draft.student.trim()) {
      return;
    }

    const rawLessons: Lesson[] =
      !draft.id && lessonRepeatMode === 'weekly'
        ? Array.from({ length: WEEKLY_SERIES_LENGTH }, (_, index) => ({
            id: crypto.randomUUID(),
            student: draft.student.trim(),
            subject: draft.subject,
            date: addDays(draft.date, index * 7),
            time: draft.time,
            durationMinutes: draft.durationMinutes,
            basePriceKopecks: draft.basePriceKopecks,
            note: draft.note.trim(),
          }))
        : [
            {
              id: draft.id ?? crypto.randomUUID(),
              student: draft.student.trim(),
              subject: draft.subject,
              date: draft.date,
              time: draft.time,
              durationMinutes: draft.durationMinutes,
              basePriceKopecks: draft.basePriceKopecks,
              note: draft.note.trim(),
            },
          ];

    const priceReferenceTime = new Date();
    const normalizedLessons = rawLessons.map((lesson) =>
      synchronizeUpcomingLessonPrice(lesson, persistedStudents.current, priceReferenceTime),
    );

    if (normalizedLessons.some((lesson) => !isLessonWithinSchedule(lesson))) {
      setLessonEditorError('Урок должен закончиться не позднее 21:00.');
      return;
    }

    const conflicts = findLessonConflicts(normalizedLessons, lessons);
    if (conflicts.length) {
      const conflictingSlots = [...new Set(conflicts.map((conflict) => {
        const date = conflictDateFormatter.format(new Date(`${conflict.date}T12:00:00`));
        return `${date} ${conflict.time}`;
      }))];
      setLessonEditorError(`Конфликт времени: ${conflictingSlots.join(', ')}.`);
      return;
    }

    const changedLessonIds = new Set(normalizedLessons.map((lesson) => lesson.id));
    const changedSlots = new Set(normalizedLessons.map((lesson) => `${lesson.date}-${lesson.time}`));

    const previousLessons = lessons;
    const optimisticLessons = sortLessons([
      ...lessons.filter((lesson) => !changedLessonIds.has(lesson.id) && !changedSlots.has(`${lesson.date}-${lesson.time}`)),
      ...normalizedLessons,
    ]);

    setLessons(optimisticLessons);
    beginDataMutation();
    setIsSaving(true);
    setStatusMessage('');
    closeEditor();

    try {
      await enqueueLessonOperation(async () => {
        await saveLessons(normalizedLessons);
        if (isMutationAuthorized(authorization)) {
          await refreshLessons();
        }
      });
    } catch (error) {
      if (!isMutationAuthorized(authorization)) {
        return;
      }
      setLessons(previousLessons);
      setStatusMessage(getLessonPersistenceError(error, 'Не удалось сохранить урок. Попробуй еще раз.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteLesson(lessonId: string) {
    if (!isEditor) {
      return;
    }
    const authorization = captureMutationAuthorization();

    const previousLessons = lessons;

    beginDataMutation();
    setLessons((currentLessons) => currentLessons.filter((lesson) => lesson.id !== lessonId));
    setIsSaving(true);
    setStatusMessage('');
    closeEditor();

    try {
      await enqueueLessonOperation(() => removeLesson(lessonId));
    } catch {
      if (!isMutationAuthorized(authorization)) {
        return;
      }
      setLessons(previousLessons);
      setStatusMessage('Не удалось удалить урок. Попробуй еще раз.');
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteLessonForever(lessonId: string) {
    if (!isEditor) {
      return;
    }
    const authorization = captureMutationAuthorization();

    const targetLesson = lessons.find((lesson) => lesson.id === lessonId);

    if (!targetLesson) {
      return;
    }

    const lessonsToDelete = lessons.filter((lesson) => isSameFutureWeeklyLesson(lesson, targetLesson));
    const shouldDelete = window.confirm(`Удалить этот урок и все будущие такие же занятия?\nБудет удалено: ${lessonsToDelete.length}.`);

    if (!shouldDelete) {
      return;
    }

    const previousLessons = lessons;
    const lessonIdsToDelete = lessonsToDelete.map((lesson) => lesson.id);
    const lessonIdsToDeleteSet = new Set(lessonIdsToDelete);

    beginDataMutation();
    setLessons((currentLessons) => currentLessons.filter((lesson) => !lessonIdsToDeleteSet.has(lesson.id)));
    setIsSaving(true);
    setStatusMessage('');
    closeEditor();

    try {
      await enqueueLessonOperation(async () => {
        await removeLessons(lessonIdsToDelete);
        if (isMutationAuthorized(authorization)) {
          await refreshLessons();
        }
      });
      if (isMutationAuthorized(authorization)) {
        setStatusMessage('Урок удален навсегда.');
      }
    } catch {
      if (!isMutationAuthorized(authorization)) {
        return;
      }
      setLessons(previousLessons);
      setStatusMessage('Не удалось удалить уроки. Попробуй еще раз.');
    } finally {
      setIsSaving(false);
    }
  }

  async function saveStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isEditor) {
      return;
    }
    const authorization = captureMutationAuthorization();

    const normalizedStudent: Student = {
      id: crypto.randomUUID(),
      firstName: studentDraft.firstName.trim(),
      lastName: studentDraft.lastName.trim(),
      subject: studentDraft.subject,
      pricePerLesson: normalizePrice(studentDraft.pricePerLesson),
    };

    if (!normalizedStudent.firstName) {
      return;
    }

    const normalizedName = formatStudentName(normalizedStudent).toLocaleLowerCase('ru');
    const hasDuplicate = students.some(
      (student) => student.subject === normalizedStudent.subject && formatStudentName(student).toLocaleLowerCase('ru') === normalizedName,
    );

    if (hasDuplicate) {
      setStatusMessage('Такой адепт уже есть в выбранном предмете.');
      return;
    }

    const previousStudents = students;

    beginDataMutation();
    setStudents(sortStudents([...students, normalizedStudent]));
    setStudentDraft(createEmptyStudent());
    setIsSaving(true);
    setStatusMessage('');

    try {
      await enqueueStudentOperation(async () => {
        await saveStudentToStorage(normalizedStudent);
        if (!isMutationAuthorized(authorization)) {
          return;
        }
        persistedStudents.current = sortStudents([
          ...persistedStudents.current.filter((student) => student.id !== normalizedStudent.id),
          normalizedStudent,
        ]);
        await refreshStudents();
      });
    } catch {
      if (!isMutationAuthorized(authorization)) {
        return;
      }
      setStudents(previousStudents);
      setStatusMessage('Не удалось сохранить адепта. Попробуй еще раз.');
    } finally {
      setIsSaving(false);
    }
  }

  async function updateStudentPrice(studentId: string, price: number) {
    if (!isEditor) {
      return;
    }
    const authorization = captureMutationAuthorization();

    const studentToUpdate = students.find((student) => student.id === studentId);

    if (!studentToUpdate) {
      return;
    }

    const updatedStudent = { ...studentToUpdate, pricePerLesson: normalizePrice(price) };
    const previousStudents = students;
    const updatedStudents = sortStudents(
      students.map((student) => (student.id === studentId ? updatedStudent : student)),
    );

    beginDataMutation();
    setStudents(updatedStudents);
    setStatusMessage('');

    try {
      await enqueueStudentOperation(async () => {
        await saveStudentToStorage(updatedStudent);
        if (!isMutationAuthorized(authorization)) {
          return;
        }
        persistedStudents.current = sortStudents(
          persistedStudents.current.map((student) => (
            student.id === updatedStudent.id ? updatedStudent : student
          )),
        );
        try {
          await enqueueLessonOperation(async () => {
            const currentLessons = await loadLessons();
            if (!isMutationAuthorized(authorization)) {
              return;
            }
            const priceUpdates = collectFutureLessonPriceUpdates(
              currentLessons,
              persistedStudents.current,
            );
            if (!priceUpdates.length) {
              return;
            }

            setLessons((visibleLessons) => mergeLessonUpdates(visibleLessons, priceUpdates));
            await saveLessons(priceUpdates);
          });
        } catch {
          if (isMutationAuthorized(authorization)) {
            setStatusMessage('Цена ученика сохранена, но не удалось обновить будущие уроки. Обнови данные, чтобы повторить попытку.');
          }
        }
        if (isMutationAuthorized(authorization)) {
          await refreshStudents();
        }
      });
    } catch {
      if (!isMutationAuthorized(authorization)) {
        return;
      }
      setStudents(previousStudents);
      setStatusMessage('Не удалось сохранить цену адепта. Попробуй еще раз.');
    }
  }

  async function deleteStudent(studentId: string) {
    if (!isEditor) {
      return;
    }
    const authorization = captureMutationAuthorization();

    const deletedStudent = students.find((student) => student.id === studentId);
    const previousStudents = students;

    beginDataMutation();
    setStudents((currentStudents) => currentStudents.filter((student) => student.id !== studentId));
    setStatusMessage('');
    setIsSaving(true);

    if (draft && deletedStudent && draft.student === formatStudentName(deletedStudent)) {
      setDraft({ ...draft, student: '' });
    }

    try {
      await enqueueStudentOperation(async () => {
        await removeStudent(studentId);
        if (isMutationAuthorized(authorization)) {
          persistedStudents.current = persistedStudents.current.filter((student) => student.id !== studentId);
        }
      });
    } catch {
      if (!isMutationAuthorized(authorization)) {
        return;
      }
      setStudents(previousStudents);
      setStatusMessage('Не удалось удалить адепта. Попробуй еще раз.');
    } finally {
      setIsSaving(false);
    }
  }

  async function moveLesson(lessonId: string, date: string, time: string) {
    if (!isEditor) {
      return;
    }
    const authorization = captureMutationAuthorization();

    const movedLesson = lessons.find((lesson) => lesson.id === lessonId);

    if (!movedLesson || (movedLesson.date === date && movedLesson.time === time)) {
      return;
    }

    const candidate = synchronizeUpcomingLessonPrice(
      { ...movedLesson, date, time },
      persistedStudents.current,
      new Date(),
    );

    if (!isLessonWithinSchedule(candidate)) {
      setStatusMessage('Урок должен закончиться не позднее 21:00.');
      return;
    }

    if (findLessonConflicts([candidate], lessons).length) {
      setStatusMessage('В это время уже есть другой урок.');
      return;
    }

    const previousLessons = lessons;
    const optimisticLessons = sortLessons([
      ...lessons.filter((lesson) => lesson.id !== candidate.id),
      candidate,
    ]);

    beginDataMutation();
    setLessons(optimisticLessons);
    setIsSaving(true);
    setStatusMessage('');

    try {
      await enqueueLessonOperation(async () => {
        await saveLessons([candidate]);
        if (isMutationAuthorized(authorization)) {
          await refreshLessons();
        }
      });
    } catch (error) {
      if (!isMutationAuthorized(authorization)) {
        return;
      }
      setLessons(previousLessons);
      setStatusMessage(getLessonPersistenceError(error, 'Не удалось перенести урок. Попробуй еще раз.'));
    } finally {
      setIsSaving(false);
    }
  }

  if (isAuthLoading) {
    return (
      <main className="app-shell login-shell">
        <section className="login-card" aria-label="Проверка сессии">
          <div className="login-copy">
            <p className="eyebrow">
              <Sparkles size={15} />
              Золотой распорядок
            </p>
            <h1>Проверяю доступ</h1>
          </div>
        </section>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="app-shell login-shell">
        <ThemeToggle theme={theme} onToggle={toggleTheme} className="login-theme-toggle" />
        <section className="login-card" aria-label="Вход в расписание">
          <div className="login-copy">
            <p className="eyebrow">
              <Sparkles size={15} />
              Золотой распорядок
            </p>
            <h1>Контракт ожидает подписи</h1>
          </div>

          <form className="login-form" onSubmit={handleLogin}>
            <label>
              Email
              <input
                autoComplete="email"
                autoFocus
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label>
              Пароль
              <input autoComplete="current-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            </label>
            {authError && <p className="auth-error">{authError}</p>}
            <button type="submit" className="primary-button" disabled={isAuthSubmitting}>
              <KeyRound size={17} />
              {isAuthSubmitting ? 'Вхожу...' : 'Войти'}
            </button>
          </form>
        </section>

        <aside className="character-panel login-character" aria-label="Декоративный портрет Чжун Ли">
          <img src={activeCharacter.src} alt={activeCharacter.alt} />
        </aside>
      </main>
    );
  }

  return (
    <WorkspaceFrame
      characterSrc={activeCharacter.src}
      characterAlt={activeCharacter.alt}
      characterVisibleLeftRatio={activeCharacter.visibleLeftRatio}
      characterScheduleOverlap={activeCharacter.scheduleOverlap}
    >
      <main className="app-shell">
      <div className="layout-shell">
        <div className="schedule-panel">
          <header className="topbar">
            <div className="hero-copy">
              <p className="eyebrow">
                <Sparkles size={15} />
                Золотой распорядок
              </p>
              <p className="hero-line">Контракты соблюдаются, уроки выполняются</p>
            </div>
            <div className="week-controls" aria-label="Навигация по неделям">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
              <button
                type="button"
                className="price-toggle-button"
                onClick={() => setShowPrices((currentValue) => !currentValue)}
                title={showPrices ? 'Скрыть цены' : 'Показать цены'}
                aria-label={showPrices ? 'Скрыть цены' : 'Показать цены'}
              >
                <svg className="mora-icon" viewBox="0 0 64 64" aria-hidden="true">
                  <defs>
                    <radialGradient id="mora-coin-fill" cx="24" cy="17" r="42" gradientUnits="userSpaceOnUse">
                      <stop offset="0" stopColor="#fff7b8" />
                      <stop offset="0.42" stopColor="#e8bd42" />
                      <stop offset="0.74" stopColor="#b97821" />
                      <stop offset="1" stopColor="#704014" />
                    </radialGradient>
                    <linearGradient id="mora-mark-fill" x1="18" y1="9" x2="47" y2="54" gradientUnits="userSpaceOnUse">
                      <stop offset="0" stopColor="#fff0a3" />
                      <stop offset="0.52" stopColor="#d69a28" />
                      <stop offset="1" stopColor="#7b4514" />
                    </linearGradient>
                  </defs>
                  <circle cx="32" cy="32" r="28" fill="url(#mora-coin-fill)" stroke="#7b4514" strokeWidth="3" />
                  <circle cx="32" cy="32" r="23" fill="none" stroke="#6b3d13" strokeWidth="1.8" opacity="0.6" />
                  <circle className="mora-inner-ring" cx="32" cy="32" r="20" />
                  <path className="mora-star" d="M32 10 38 25 54 32 38 39 32 54 26 39 10 32 26 25Z" />
                  <path className="mora-mark" d="M32 8C39 18 42 27 37 36 35 39 33 42 32 46 31 42 29 39 27 36 22 27 25 18 32 8Z" />
                  <path className="mora-mark" d="M9 39C20 32 29 29 37 35 40 37 43 39 47 40 43 41 40 43 37 45 28 51 19 48 9 39Z" />
                  <path className="mora-mark" d="M55 39C44 32 35 29 27 35 24 37 21 39 17 40 21 41 24 43 27 45 36 51 45 48 55 39Z" />
                  <path className="mora-cut" d="M32 20C35 27 35 32 32 37 29 32 29 27 32 20Z" />
                  <path className="mora-cut" d="M21 39C28 35 33 35 38 38 32 41 27 42 21 39Z" />
                  <path className="mora-cut" d="M43 39C36 35 31 35 26 38 32 41 37 42 43 39Z" />
                </svg>
              </button>
              <button type="button" className="icon-button" onClick={() => setIsStudentManagerOpen(true)} title="Адепты">
                <Users size={18} />
              </button>
              <button type="button" className="icon-button" onClick={handleLogout} title="Выйти">
                <LogOut size={17} />
              </button>
              <button type="button" className="icon-button" onClick={() => setWeekStart(addDays(weekStart, -7))} title="Предыдущая неделя">
                <ChevronLeft size={18} />
              </button>
              <button type="button" className="today-button" onClick={() => setWeekStart(startOfWeek(getTodayIso()))}>
                Сегодня
              </button>
              <button type="button" className="icon-button" onClick={() => setWeekStart(addDays(weekStart, 7))} title="Следующая неделя">
                <ChevronRight size={18} />
              </button>
            </div>
          </header>

          <section className="calendar-toolbar" aria-label="Текущая неделя">
            <div className="week-summary">
              <strong>{currentWeekLabel}</strong>
              <span>{currentWeekLessonsCount} занятий</span>
              {showPrices && <span>{formatPriceKopecks(currentWeekLessonsTotalKopecks)}</span>}
              <span>{currentWeekStudentsCount} адептов</span>
            </div>
            <div className="storage-status" data-mode={scheduleStorageMode}>
              <span>{scheduleStorageMode === 'online' ? 'Контракт записан' : 'Локальный черновик'}</span>
              <button type="button" className="icon-button small-icon-button" onClick={() => void refreshEverything()} title="Обновить данные">
                <RefreshCw size={16} />
              </button>
            </div>
          </section>

          {statusMessage && <p className="status-message">{statusMessage}</p>}

          <section className="calendar" aria-label="Недельное расписание">
            <div className="calendar-grid calendar-header">
              <div className="time-heading">Время</div>
              {weekDays.map((day) => (
                <div className="day-heading" key={day}>
                  <span>{dayFormatter.format(new Date(`${day}T12:00:00`))}</span>
                  <strong>{dateFormatter.format(new Date(`${day}T12:00:00`))}</strong>
                </div>
              ))}
            </div>

            {DISPLAY_HOURS.map((hour) => {
              const time = toHourTime(hour);
              return (
                <div className="calendar-grid calendar-row" key={time}>
                  <div className="time-cell">{time}</div>
                  {weekDays.map((day) => {
                    const slotLessons = lessonsBySlot[`${day}-${time}`] ?? [];

                    return (
                      <button
                        type="button"
                        className={`slot ${slotLessons.length ? 'has-lesson' : ''}`}
                        key={`${day}-${time}`}
                        onClick={() => {
                          if (isEditor) {
                            openEditor(day, time);
                          }
                        }}
                        onDragOver={(event) => {
                          if (isEditor) {
                            event.preventDefault();
                          }
                        }}
                        onDrop={() => {
                          if (isEditor && draggedLessonId) {
                            const draggedLesson = lessons.find((lesson) => lesson.id === draggedLessonId);
                            const targetTime =
                              draggedLesson && time !== '20:00' ? `${time.slice(0, 2)}:${draggedLesson.time.slice(3, 5)}` : time;
                            void moveLesson(draggedLessonId, day, targetTime);
                            setDraggedLessonId(null);
                          }
                        }}
                        aria-label={`Ячейка ${fullDateFormatter.format(new Date(`${day}T12:00:00`))}, ${time}`}
                        disabled={isLoading || isSaving || !isEditor}
                      >
                        {slotLessons.length ? (
                          <span className="slot-lessons">
                            {slotLessons.map((lesson) => (
                              <article
                                className={`lesson-card subject-${lesson.subject}`}
                                data-lesson-id={lesson.id}
                                draggable={isEditor && !isSaving}
                                key={lesson.id}
                                style={{
                                  '--lesson-offset': `${(getMinuteOffset(lesson.time) / 60) * 100}%`,
                                  '--lesson-height': `${(lesson.durationMinutes / 60) * 100}%`,
                                } as CSSProperties}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  if (isEditor) {
                                    openEditor(day, lesson.time);
                                  }
                                }}
                                onDragStart={(event) => {
                                  event.stopPropagation();
                                  if (isEditor) {
                                    setDraggedLessonId(lesson.id);
                                  }
                                }}
                                onDragEnd={() => setDraggedLessonId(null)}
                              >
                                <span>
                                  {SUBJECT_LABELS[lesson.subject]} ·{' '}
                                  <span className="lesson-time">
                                    {lesson.time}–{getLessonEndTime(lesson)}
                                  </span>
                                </span>
                                <strong>{lesson.student}</strong>
                                {showPrices && <small className="lesson-price">{formatPriceKopecks(getLessonTotalPriceKopecks(lesson))}</small>}
                                {lesson.note && <small>{lesson.note}</small>}
                              </article>
                            ))}
                          </span>
                        ) : (
                          <span className="empty-slot">
                            {isEditor && <Plus size={15} aria-hidden="true" />}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {isLoading && <div className="calendar-state">Загружаю расписание...</div>}
          </section>
        </div>

        <div className="character-slot" aria-hidden="true" />
      </div>

      {draft &&
        createPortal(
          <div className="modal-backdrop" role="presentation" onMouseDown={closeEditor}>
          <form className="lesson-modal" onSubmit={saveLesson} onMouseDown={(event) => event.stopPropagation()}>
            <header>
              <div>
                <p>{fullDateFormatter.format(new Date(`${draft.date}T12:00:00`))}</p>
                <h2>{draft.id ? 'Редактировать урок' : 'Новый урок'}</h2>
              </div>
              <button type="button" className="icon-button" onClick={closeEditor} title="Закрыть">
                <X size={18} />
              </button>
            </header>

            <label>
              Предмет
              <select autoFocus value={draft.subject} onChange={(event) => updateDraftSubject(event.target.value as Subject)}>
                <option value="english">Английский</option>
                <option value="physics">Физика</option>
              </select>
            </label>

            <label>
              Адепт
              <select value={draft.student} onChange={(event) => updateDraftStudent(event.target.value)} required>
                <option value="" disabled>
                  Выбери адепта
                </option>
                {studentOptions.map((student) => (
                  <option value={student} key={student}>
                    {student}
                  </option>
                ))}
              </select>
            </label>
            {isEditor && !studentOptions.length && (
              <button type="button" className="link-button" onClick={() => setIsStudentManagerOpen(true)}>
                Добавить адепта
              </button>
            )}

            <fieldset className="duration-fieldset">
              <legend>Длительность</legend>
              <div className="segmented-control">
                {([60, 90] as const).map((durationMinutes) => (
                  <label className={draft.durationMinutes === durationMinutes ? 'is-active' : ''} key={durationMinutes}>
                    <input
                      type="radio"
                      name="lesson-duration"
                      value={durationMinutes}
                      checked={draft.durationMinutes === durationMinutes}
                      onChange={() => setDraft({ ...draft, durationMinutes })}
                    />
                    {durationMinutes === 60 ? '1 час' : '1,5 часа'}
                  </label>
                ))}
              </div>
            </fieldset>

            {!draft.id && (
              <fieldset className="repeat-fieldset">
                <legend>Тип занятия</legend>
                <div className="segmented-control">
                  <label className={lessonRepeatMode === 'single' ? 'is-active' : ''}>
                    <input
                      type="radio"
                      name="lesson-repeat"
                      value="single"
                      checked={lessonRepeatMode === 'single'}
                      onChange={() => setLessonRepeatMode('single')}
                    />
                    Разово
                  </label>
                  <label className={lessonRepeatMode === 'weekly' ? 'is-active' : ''}>
                    <input
                      type="radio"
                      name="lesson-repeat"
                      value="weekly"
                      checked={lessonRepeatMode === 'weekly'}
                      onChange={() => setLessonRepeatMode('weekly')}
                    />
                    Постоянно
                  </label>
                </div>
              </fieldset>
            )}

            <div className="modal-row">
              <label>
                Дата
                <input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
              </label>
              <fieldset className="time-fieldset">
                <legend>Начало</legend>
                <div className="time-parts">
                  <label>
                    Часы
                    <select value={getTimeHour(draft.time)} onChange={(event) => setDraft({ ...draft, time: composeTime(event.target.value, getTimeMinutes(draft.time)) })}>
                      {HOUR_OPTIONS.map((hour) => (
                        <option value={hour} key={hour}>
                          {hour}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Минуты
                    <select value={getTimeMinutes(draft.time)} onChange={(event) => setDraft({ ...draft, time: composeTime(getTimeHour(draft.time), event.target.value) })}>
                      {getMinuteOptions(draft.time).map((minutes) => (
                        <option value={minutes} key={minutes}>
                          {minutes}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </fieldset>
            </div>

            <label>
              Заметка
              <textarea
                value={draft.note}
                onChange={(event) => setDraft({ ...draft, note: event.target.value })}
                placeholder="Что пройти, что подготовить"
                rows={3}
              />
            </label>

            {lessonEditorError && <p className="auth-error lesson-editor-error">{lessonEditorError}</p>}

            <footer>
              {draft.id && (
                <div className="danger-actions">
                  <button type="button" className="danger-button" onClick={() => void deleteLesson(draft.id!)} disabled={isSaving} title="Удалить только этот урок">
                    <Trash2 size={17} />
                    Удалить
                  </button>
                  <button
                    type="button"
                    className="danger-button permanent-danger-button"
                    onClick={() => void deleteLessonForever(draft.id!)}
                    disabled={isSaving}
                    title="Удалить этот урок и все будущие такие же занятия"
                  >
                    <Trash2 size={17} />
                    Удалить навсегда
                  </button>
                </div>
              )}
              <button type="submit" className="primary-button" disabled={isSaving}>
                <Save size={17} />
                Сохранить
              </button>
            </footer>
          </form>
          </div>,
          document.body,
        )}

      {isStudentManagerOpen &&
        createPortal(
          <div className="modal-backdrop" role="presentation" onMouseDown={() => setIsStudentManagerOpen(false)}>
          <section className="lesson-modal student-modal" aria-label="Управление адептами" onMouseDown={(event) => event.stopPropagation()}>
            <header>
              <div>
                <p>{students.length} адептов в списке</p>
                <h2>Адепты</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setIsStudentManagerOpen(false)} title="Закрыть">
                <X size={18} />
              </button>
            </header>

            {isEditor && (
              <form className="student-form" onSubmit={saveStudent}>
              <div className="student-form-grid">
                <label>
                  Имя
                  <input
                    autoFocus
                    value={studentDraft.firstName}
                    onChange={(event) => setStudentDraft({ ...studentDraft, firstName: event.target.value })}
                    required
                  />
                </label>
                <label>
                  Фамилия
                  <input value={studentDraft.lastName} onChange={(event) => setStudentDraft({ ...studentDraft, lastName: event.target.value })} />
                </label>
                <label>
                  Предмет
                  <select value={studentDraft.subject} onChange={(event) => setStudentDraft({ ...studentDraft, subject: event.target.value as Subject })}>
                    <option value="english">Английский</option>
                    <option value="physics">Физика</option>
                  </select>
                </label>
                <label>
                  Цена
                  <input
                    type="number"
                    min="0"
                    step="25"
                    value={studentDraft.pricePerLesson}
                    onChange={(event) => setStudentDraft({ ...studentDraft, pricePerLesson: normalizePrice(event.target.value) })}
                  />
                </label>
              </div>
              <button type="submit" className="primary-button" disabled={isSaving}>
                <UserPlus size={17} />
                Добавить
              </button>
              </form>
            )}

            <div className="student-lists">
              {(Object.keys(SUBJECT_LABELS) as Subject[]).map((subject) => (
                <section className="student-group" key={subject} aria-label={SUBJECT_LABELS[subject]}>
                  <h3>{SUBJECT_LABELS[subject]}</h3>
                  {studentsBySubject[subject].length ? (
                    <ul>
                      {studentsBySubject[subject].map((student) => (
                        <li key={student.id}>
                          <span>{formatStudentName(student)}</span>
                          <label className="student-price-field">
                            <span>Цена</span>
                            <input
                              type="number"
                              min="0"
                              step="25"
                              value={student.pricePerLesson}
                              disabled={!isEditor}
                              onChange={(event) => {
                                if (!isEditor) {
                                  return;
                                }

                                const pricePerLesson = normalizePrice(event.target.value);
                                setStudents((currentStudents) =>
                                  sortStudents(currentStudents.map((currentStudent) => (currentStudent.id === student.id ? { ...currentStudent, pricePerLesson } : currentStudent))),
                                );
                              }}
                              onBlur={(event) => {
                                if (isEditor) {
                                  void updateStudentPrice(student.id, normalizePrice(event.target.value));
                                }
                              }}
                            />
                          </label>
                          {isEditor && (
                          <button type="button" className="icon-button small-icon-button" onClick={() => void deleteStudent(student.id)} title="Удалить адепта">
                            <Trash2 size={15} />
                          </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="empty-students">Пока никого</p>
                  )}
                </section>
              ))}
            </div>
          </section>
          </div>,
          document.body,
        )}
      </main>
    </WorkspaceFrame>
  );
}
