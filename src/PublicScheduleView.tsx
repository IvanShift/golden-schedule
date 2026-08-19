import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import {
  loadPublicScheduleWeek,
  PublicScheduleLoadError,
  PublicScheduleUnavailableError,
  type PublicLesson,
} from './publicScheduleStorage';
import type { Subject } from './types';

const DISPLAY_HOURS = Array.from({ length: 12 }, (_, index) => index + 9);
const SUBJECT_LABELS: Record<Subject, string> = {
  english: 'Английский',
  physics: 'Физика',
};
const dayFormatter = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });
const dateFormatter = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit' });

export const PUBLIC_SCHEDULE_REFRESH_MS = 15_000;

export type PublicScheduleViewProps = {
  token: string | null;
  now?: () => Date;
  loadWeek?: typeof loadPublicScheduleWeek;
};

function toLocalIsoDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addPublicDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T12:00:00`);
  date.setDate(date.getDate() + days);
  return toLocalIsoDate(date);
}

function startOfWeek(isoDate: string) {
  const date = new Date(`${isoDate}T12:00:00`);
  const day = date.getDay() || 7;
  return addPublicDays(isoDate, 1 - day);
}

function getWeekDays(weekStart: string) {
  return Array.from({ length: 7 }, (_, index) => addPublicDays(weekStart, index));
}

function getHourSlotTime(time: string) {
  return `${time.slice(0, 2)}:00`;
}

function getMinuteOffset(time: string) {
  return Number(time.slice(3, 5));
}

function getPublicLessonEndTime(lesson: PublicLesson) {
  const startMinutes = Number(lesson.time.slice(0, 2)) * 60 + Number(lesson.time.slice(3, 5));
  const endMinutes = startMinutes + lesson.durationMinutes;
  return `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
}

function getWeekLabel(weekStart: string) {
  const firstDay = new Date(`${weekStart}T12:00:00`);
  const lastDay = new Date(`${addPublicDays(weekStart, 6)}T12:00:00`);
  return `${dateFormatter.format(firstDay)} — ${dateFormatter.format(lastDay)}`;
}

export function PublicScheduleView({
  token,
  now = () => new Date(),
  loadWeek = loadPublicScheduleWeek,
}: PublicScheduleViewProps) {
  const [currentWeekStart, setCurrentWeekStart] = useState(() => startOfWeek(toLocalIsoDate(now())));
  const [weekStart, setWeekStart] = useState(currentWeekStart);
  const [lessons, setLessons] = useState<PublicLesson[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(Boolean(token));
  const [hasSuccessfulData, setHasSuccessfulData] = useState(false);
  const [isUnavailable, setIsUnavailable] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [retryNumber, setRetryNumber] = useState(0);
  const [stateToken, setStateToken] = useState(token);
  const activeTokenRef = useRef(token);
  const currentWeekStartRef = useRef(currentWeekStart);
  const hasSuccessfulDataRef = useRef(false);
  const requestGenerationRef = useRef(0);
  const unavailableTokenRef = useRef<string | null>(null);
  const weekDays = useMemo(() => getWeekDays(weekStart), [weekStart]);
  const lessonsBySlot = useMemo(() => {
    return lessons.reduce<Record<string, PublicLesson[]>>((bySlot, lesson) => {
      const key = `${lesson.date}-${getHourSlotTime(lesson.time)}`;
      (bySlot[key] ??= []).push(lesson);
      return bySlot;
    }, {});
  }, [lessons]);

  useEffect(() => {
    document.documentElement.dataset.theme = 'light';
  }, []);

  useEffect(() => {
    if (activeTokenRef.current !== token) {
      activeTokenRef.current = token;
      unavailableTokenRef.current = null;
      hasSuccessfulDataRef.current = false;
      setStateToken(token);
      setLessons([]);
      setHasSuccessfulData(false);
      setIsInitialLoading(Boolean(token));
      setIsUnavailable(false);
      setStatusMessage(null);
    }

    if (!token || unavailableTokenRef.current === token) {
      return;
    }

    const activeToken = token;
    let active = true;
    setIsUnavailable(false);

    let intervalId: number | null = null;

    async function refresh() {
      if (unavailableTokenRef.current === activeToken) {
        return;
      }

      // The page may stay open across midnight, so the calendar week is re-read
      // before every request. Asking for a past week is rejected by the server
      // with the same error a revoked link produces.
      const calendarWeekStart = startOfWeek(toLocalIsoDate(now()));
      if (calendarWeekStart !== currentWeekStartRef.current) {
        currentWeekStartRef.current = calendarWeekStart;
        setCurrentWeekStart(calendarWeekStart);
      }
      if (weekStart < calendarWeekStart) {
        setWeekStart(calendarWeekStart);
        return;
      }

      const generation = ++requestGenerationRef.current;
      const isInitialRequest = !hasSuccessfulDataRef.current;
      if (isInitialRequest) {
        setIsInitialLoading(true);
        setStatusMessage(null);
      }

      try {
        const nextLessons = await loadWeek(activeToken, weekStart);
        if (!active || generation !== requestGenerationRef.current) {
          return;
        }
        hasSuccessfulDataRef.current = true;
        setHasSuccessfulData(true);
        setLessons(nextLessons);
        setIsInitialLoading(false);
        setIsUnavailable(false);
        setStatusMessage(null);
      } catch (error: unknown) {
        if (!active || generation !== requestGenerationRef.current) {
          return;
        }
        setIsInitialLoading(false);
        if (error instanceof PublicScheduleUnavailableError) {
          unavailableTokenRef.current = activeToken;
          stopRefreshLifecycle();
          setIsUnavailable(true);
          return;
        }
        setStatusMessage(
          hasSuccessfulDataRef.current
            ? 'Не удалось обновить'
            : error instanceof PublicScheduleLoadError
              ? error.message
              : 'Не удалось загрузить расписание',
        );
      }
    }

    const handleFocus = () => void refresh();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };
    const stopRefreshLifecycle = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };

    void refresh();

    if (unavailableTokenRef.current !== activeToken) {
      intervalId = window.setInterval(() => {
        if (document.visibilityState !== 'hidden') {
          void refresh();
        }
      }, PUBLIC_SCHEDULE_REFRESH_MS);
      window.addEventListener('focus', handleFocus);
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      active = false;
      requestGenerationRef.current += 1;
      stopRefreshLifecycle();
    };
  }, [loadWeek, retryNumber, token, weekStart]);

  const isTokenStateCurrent = stateToken === token;

  if (!token || (isTokenStateCurrent && isUnavailable)) {
    return (
      <main className="public-schedule-page public-schedule-state" data-theme="light">
        <section role="alert">
          <h1>Ссылка больше не действует</h1>
          <p>Попросите Ладу прислать новую ссылку на расписание.</p>
        </section>
      </main>
    );
  }

  if (!isTokenStateCurrent || isInitialLoading) {
    return (
      <main className="public-schedule-page public-schedule-state" data-theme="light">
        <section aria-live="polite">
          <p>Загрузка расписания…</p>
        </section>
      </main>
    );
  }

  if (statusMessage && !hasSuccessfulData) {
    return (
      <main className="public-schedule-page public-schedule-state" data-theme="light">
        <section role="alert">
          <h1>{statusMessage}</h1>
          <button className="public-retry-button" type="button" onClick={() => setRetryNumber((value) => value + 1)}>
            Повторить
          </button>
        </section>
      </main>
    );
  }

  const isPreviousDisabled = weekStart <= currentWeekStart;

  return (
    <main className="public-schedule-page" data-theme="light">
      <section className="public-schedule-panel" aria-label="Расписание на неделю">
        <header className="public-schedule-header">
          <div>
            <p>Расписание</p>
            <h1>{getWeekLabel(weekStart)}</h1>
          </div>
          <nav className="public-week-controls" aria-label="Навигация по неделям">
            <button
              type="button"
              className="public-week-button"
              title="Предыдущая неделя"
              aria-label="Предыдущая неделя"
              disabled={isPreviousDisabled}
              onClick={() => setWeekStart((currentWeek) => (currentWeek <= currentWeekStart ? currentWeekStart : addPublicDays(currentWeek, -7)))}
            >
              ←
            </button>
            <button type="button" className="public-today-button" onClick={() => setWeekStart(currentWeekStart)}>
              Сегодня
            </button>
            <button
              type="button"
              className="public-week-button"
              title="Следующая неделя"
              aria-label="Следующая неделя"
              onClick={() => setWeekStart((currentWeek) => addPublicDays(currentWeek, 7))}
            >
              →
            </button>
          </nav>
        </header>

        {statusMessage && <p className="public-refresh-status" role="status">{statusMessage}</p>}

        {!lessons.length && <p className="public-empty-week">На этой неделе занятий нет</p>}

        <section className="public-calendar" aria-label="Недельное расписание">
          <div className="public-calendar-grid public-calendar-header">
            <div className="public-time-heading">Время</div>
            {weekDays.map((day) => (
              <div className="public-day-heading" key={day}>
                <span>{dayFormatter.format(new Date(`${day}T12:00:00`))}</span>
                <strong>{dateFormatter.format(new Date(`${day}T12:00:00`))}</strong>
              </div>
            ))}
          </div>

          {DISPLAY_HOURS.map((hour) => {
            const time = `${String(hour).padStart(2, '0')}:00`;
            return (
              <div className="public-calendar-grid public-calendar-row" key={time}>
                <div className="public-time-cell">{time}</div>
                {weekDays.map((day) => (
                  <div className="public-slot" key={`${day}-${time}`}>
                    {(lessonsBySlot[`${day}-${time}`] ?? []).map((lesson) => (
                      <article
                        className={`public-lesson-card subject-${lesson.subject}`}
                        key={`${lesson.date}-${lesson.time}-${lesson.studentLabel}-${lesson.subject}`}
                        style={{
                          '--lesson-offset': `${(getMinuteOffset(lesson.time) / 60) * 100}%`,
                          '--lesson-height': `${(lesson.durationMinutes / 60) * 100}%`,
                        } as CSSProperties}
                      >
                        <span>
                          {SUBJECT_LABELS[lesson.subject]} ·{' '}
                          <span className="lesson-time">{lesson.time}–{getPublicLessonEndTime(lesson)}</span>
                        </span>
                        <strong>{lesson.studentLabel}</strong>
                      </article>
                    ))}
                  </div>
                ))}
              </div>
            );
          })}
        </section>
      </section>
      <div className="public-character" aria-hidden="true" />
    </main>
  );
}
