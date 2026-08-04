# Lesson Duration and Fixed Pricing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить уроки длительностью 90 минут, фиксировать в каждом уроке его часовой тариф и точно рассчитывать стоимость с защитой от пересечений.

**Architecture:** Чистый модуль `lessonRules.ts` отвечает за время, конфликты и деньги в копейках. `App.tsx` использует эти функции для формы, карточек и недельной суммы, а `scheduleStorage.ts` сохраняет новые поля в localStorage и Supabase. SQL-триггер повторяет проверку интервалов с блокировкой даты, а серии сохраняются одним атомарным `upsert`.

**Tech Stack:** React 18, TypeScript 5, Vitest 3, happy-dom, Vite 6, Supabase/PostgreSQL.

## Global Constraints

- Допустимы только длительности `60` и `90` минут; значение по умолчанию — `60`.
- Любой урок должен заканчиваться не позже `21:00`.
- Интервалы считаются полуоткрытыми: `[start, end)`; соседние уроки разрешены, пересекающиеся запрещены.
- Серия содержит 26 еженедельных уроков и сохраняется целиком либо не сохраняется вовсе.
- Базовая цена фиксируется в уроке в целых копейках; расчёты не используют числа с плавающей точкой для денежных значений.
- Изменение тарифа ученика не меняет существующие уроки; смена ученика или предмета в уроке обновляет снимок цены.
- Интерфейс сохраняет тематический суффикс `моры`; `487,50 моры` соответствует 48 750 копейкам.
- Не применять SQL к удалённому Supabase-проекту без отдельного подтверждения пользователя; в рамках реализации изменить и проверить локальный `supabase/schema.sql`.
- Не добавлять в коммиты `.superpowers/` и не перезаписывать посторонние изменения рабочего дерева.

## Repository State Before Execution

Рабочее дерево уже содержит завершённое исправление шага цены: `src/App.tsx`, `src/App.price.test.tsx`, `package.json` и `package-lock.json`. Его нужно зафиксировать отдельным коммитом до начала feature-задач, чтобы последующие изменения `App.tsx` оставались обозримыми.

---

### Task 0: Зафиксировать готовое исправление шага цены

**Files:**
- Modify: `.gitignore`
- Existing changes: `src/App.tsx`
- Existing changes: `src/App.price.test.tsx`
- Existing changes: `package.json`
- Existing changes: `package-lock.json`

**Interfaces:**
- Consumes: существующая проверенная возможность вводить цену с шагом 25.
- Produces: чистая исходная точка для реализации длительности; `happy-dom` доступен UI-тестам.

- [ ] **Step 1: Исключить временный каталог визуального режима**

Добавить в `.gitignore` отдельную строку:

```gitignore
.superpowers/
```

- [ ] **Step 2: Повторно проверить готовый регрессионный тест**

Run: `npm.cmd test -- src/App.price.test.tsx`

Expected: PASS, `1 passed`; значение `325` не создаёт `stepMismatch` ни в одном поле цены.

- [ ] **Step 3: Проверить точный состав коммита**

Run:

```powershell
git add -- .gitignore package.json package-lock.json src/App.tsx src/App.price.test.tsx
git diff --cached --name-only
```

Expected: перечислены только пять файлов из команды; каталог `.superpowers/` отсутствует.

- [ ] **Step 4: Сделать отдельный коммит**

```powershell
git commit -m "Allow lesson prices in increments of 25"
```

### Task 1: Предметная логика времени и стоимости

**Files:**
- Create: `src/lessonRules.ts`
- Create: `src/lessonRules.test.ts`
- Modify: `src/types.ts`
- Modify: `src/scheduleStorage.ts` (только начальные литералы уроков для совместимости типов)

**Interfaces:**
- Consumes: `Lesson` из `src/types.ts`.
- Produces: `LessonDurationMinutes`, `getLessonEndTime()`, `isLessonWithinSchedule()`, `doLessonsOverlap()`, `findLessonConflicts()`, `getLessonTotalPriceKopecks()` и `formatPriceKopecks()`.

- [ ] **Step 1: Написать падающие тесты правил времени и денег**

Создать `src/lessonRules.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { Lesson } from './types';
import {
  doLessonsOverlap,
  findLessonConflicts,
  formatPriceKopecks,
  getLessonEndTime,
  getLessonTotalPriceKopecks,
  isLessonWithinSchedule,
} from './lessonRules';

function lesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: 'lesson-1',
    student: 'Маша',
    subject: 'english',
    date: '2026-08-10',
    time: '15:30',
    durationMinutes: 90,
    basePriceKopecks: 32_500,
    note: '',
    ...overrides,
  };
}

describe('lesson time rules', () => {
  it('calculates the end of 60 and 90 minute lessons', () => {
    expect(getLessonEndTime(lesson({ time: '15:30', durationMinutes: 60 }))).toBe('16:30');
    expect(getLessonEndTime(lesson({ time: '15:30', durationMinutes: 90 }))).toBe('17:00');
  });

  it('allows lessons ending at 21:00 and rejects later endings', () => {
    expect(isLessonWithinSchedule(lesson({ time: '19:30', durationMinutes: 90 }))).toBe(true);
    expect(isLessonWithinSchedule(lesson({ time: '20:00', durationMinutes: 90 }))).toBe(false);
    expect(isLessonWithinSchedule(lesson({ time: '20:30', durationMinutes: 60 }))).toBe(false);
  });

  it('allows adjacent intervals and rejects overlapping intervals', () => {
    const first = lesson({ id: 'first', time: '15:30', durationMinutes: 90 });
    expect(doLessonsOverlap(first, lesson({ id: 'adjacent', time: '17:00', durationMinutes: 60 }))).toBe(false);
    expect(doLessonsOverlap(first, lesson({ id: 'overlap', time: '16:00', durationMinutes: 60 }))).toBe(true);
  });

  it('ignores the same lesson id while editing and reports every series conflict', () => {
    const candidate = lesson({ id: 'edited' });
    const conflicts = findLessonConflicts(
      [candidate, lesson({ id: 'series-2', date: '2026-08-17' })],
      [
        lesson({ id: 'edited' }),
        lesson({ id: 'other-1', time: '16:00' }),
        lesson({ id: 'other-2', date: '2026-08-17', time: '16:30' }),
      ],
    );
    expect(conflicts.map(({ candidateId, conflictingLessonId }) => [candidateId, conflictingLessonId])).toEqual([
      ['edited', 'other-1'],
      ['series-2', 'other-2'],
    ]);
  });
});

describe('lesson price rules', () => {
  it('calculates 325 rubles for 90 minutes as exactly 487 rubles 50 kopecks', () => {
    expect(getLessonTotalPriceKopecks(lesson())).toBe(48_750);
    expect(formatPriceKopecks(48_750)).toBe('487,50 моры');
    expect(formatPriceKopecks(32_500)).toBe('325 моры');
  });
});
```

- [ ] **Step 2: Запустить тест и подтвердить корректное падение**

Run: `npm.cmd test -- src/lessonRules.test.ts`

Expected: FAIL because `./lessonRules` does not exist and `Lesson` lacks the two new fields.

- [ ] **Step 3: Расширить тип урока**

Изменить `src/types.ts`:

```ts
export type LessonDurationMinutes = 60 | 90;

export type Lesson = {
  id: string;
  student: string;
  subject: Subject;
  date: string;
  time: string;
  durationMinutes: LessonDurationMinutes;
  basePriceKopecks: number;
  note: string;
};
```

Добавить к двум литералам `INITIAL_LESSONS` значения `durationMinutes: 60` и `basePriceKopecks: 0`, чтобы исходники компилировались до внедрения миграции чтения.

- [ ] **Step 4: Реализовать минимальный чистый модуль**

Создать `src/lessonRules.ts`:

```ts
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
  return (lesson.basePriceKopecks * lesson.durationMinutes) / 60;
}

const priceFormatter = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function formatPriceKopecks(priceKopecks: number) {
  return `${priceFormatter.format(priceKopecks / 100)} моры`;
}
```

- [ ] **Step 5: Запустить тест предметной логики**

Run: `npm.cmd test -- src/lessonRules.test.ts`

Expected: PASS, `5 passed`.

- [ ] **Step 6: Сделать коммит**

```powershell
git add -- src/types.ts src/lessonRules.ts src/lessonRules.test.ts src/scheduleStorage.ts
git commit -m "Add lesson duration and pricing rules"
```

### Task 2: Хранение новых полей и миграция локальных данных

**Files:**
- Modify: `src/scheduleStorage.ts`
- Modify: `src/scheduleStorage.test.ts`
- Create: `src/scheduleStorage.local.test.ts`

**Interfaces:**
- Consumes: `Lesson.durationMinutes`, `Lesson.basePriceKopecks`, `LessonDurationMinutes`.
- Produces: Supabase rows with `duration_minutes` and `base_price_kopecks`; normalized legacy local lessons; atomic `saveLessons()` payloads.

- [ ] **Step 1: Добавить падающие тесты Supabase-преобразований**

В `src/scheduleStorage.test.ts` добавить тест загрузки:

```ts
it('loads duration and fixed price from Supabase lesson rows', async () => {
  const query = {
    data: [{
      id: 'lesson-1', student: 'Маша', subject: 'english', lesson_date: '2026-08-10',
      lesson_time: '15:30:00', duration_minutes: 90, base_price_kopecks: 32_500, note: '',
    }],
    error: null,
    order: vi.fn(() => query),
    select: vi.fn(() => query),
  };
  supabaseMocks.from.mockReturnValue(query);

  await expect(loadLessons()).resolves.toEqual([expect.objectContaining({
    durationMinutes: 90,
    basePriceKopecks: 32_500,
  })]);
});
```

Добавить тест пакетного сохранения, проверяющий фактический payload:

```ts
it('saves a lesson series in one upsert with duration and fixed price', async () => {
  const rows = [
    { id: 'one', student: 'Маша', subject: 'english', lesson_date: '2026-08-10', lesson_time: '15:30', duration_minutes: 90, base_price_kopecks: 32_500, note: '' },
    { id: 'two', student: 'Маша', subject: 'english', lesson_date: '2026-08-17', lesson_time: '15:30', duration_minutes: 90, base_price_kopecks: 32_500, note: '' },
  ];
  const select = vi.fn().mockResolvedValue({ data: rows, error: null });
  const upsert = vi.fn(() => ({ select }));
  supabaseMocks.from.mockReturnValue({ upsert });

  await saveLessons(rows.map((row) => ({
    id: row.id, student: row.student, subject: 'english', date: row.lesson_date,
    time: row.lesson_time, durationMinutes: 90, basePriceKopecks: 32_500, note: '',
  })));

  expect(upsert).toHaveBeenCalledOnce();
  expect(upsert).toHaveBeenCalledWith(rows, { onConflict: 'id' });
});
```

- [ ] **Step 2: Добавить падающий тест старого localStorage**

Создать `src/scheduleStorage.local.test.ts`, замокать `supabase: null`, записать старые урок и ученика без новых полей, затем проверить:

```ts
expect(await loadLessons()).toEqual([
  expect.objectContaining({
    id: 'legacy-lesson',
    durationMinutes: 60,
    basePriceKopecks: 32_500,
  }),
]);
```

Использовать ученика с `subject: 'english'`, `firstName: 'Маша'`, `lastName: ''`, `pricePerLesson: 325` и урок со `student: 'Маша'`.

- [ ] **Step 3: Запустить storage-тесты и подтвердить падение**

Run: `npm.cmd test -- src/scheduleStorage.test.ts src/scheduleStorage.local.test.ts`

Expected: FAIL because row mappings omit both fields and legacy lessons are returned without normalization.

- [ ] **Step 4: Обновить row-типы, запросы и преобразования**

Расширить `LessonRow`:

```ts
duration_minutes?: number | null;
base_price_kopecks?: number | null;
```

Во всех lesson-операциях использовать select:

```ts
'id, student, subject, lesson_date, lesson_time, duration_minutes, base_price_kopecks, note'
```

В `lessonToRow()` добавить:

```ts
duration_minutes: lesson.durationMinutes,
base_price_kopecks: lesson.basePriceKopecks,
```

В online-ветке `saveLessons()` вызвать `upsert(lessonsToSave.map(lessonToRow), { onConflict: 'id' })`, чтобы тест и одиночное/пакетное сохранение использовали один контракт.

В `rowToLesson()` нормализовать серверные значения:

```ts
durationMinutes: row.duration_minutes === 90 ? 90 : 60,
basePriceKopecks: Math.max(0, Math.round(Number(row.base_price_kopecks) || 0)),
```

- [ ] **Step 5: Нормализовать старые локальные уроки**

После чтения JSON сопоставлять урок с локальным учеником по `subject` и `formatStudentName()`. Для отсутствующих полей использовать:

```ts
durationMinutes: storedLesson.durationMinutes === 90 ? 90 : 60,
basePriceKopecks: Number.isFinite(storedLesson.basePriceKopecks)
  ? Math.max(0, Math.round(storedLesson.basePriceKopecks))
  : (matchedStudent?.pricePerLesson ?? 0) * 100,
```

Наличие `basePriceKopecks: 0` считать сохранённым снимком и не заменять текущим тарифом.

- [ ] **Step 6: Удалить замещающее удаление одинакового слота**

В local-ветке `saveLesson()` фильтровать старый массив только по `item.id !== lesson.id`, не по `isSameSlot(item, lesson)`, и удалить ставший неиспользуемым `isSameSlot()`. В online-ветке удалить весь предварительный запрос `supabase.from('lessons').delete()` с фильтрами даты, времени и чужого `id`. Одиночное сохранение должно выполнять только `upsert`; конфликты обрабатываются правилами приложения и SQL-триггером.

- [ ] **Step 7: Запустить storage-тесты**

Run: `npm.cmd test -- src/scheduleStorage.test.ts src/scheduleStorage.local.test.ts`

Expected: PASS; серия вызывает один `upsert`, а старая локальная запись получает 60 минут и 32 500 копеек.

- [ ] **Step 8: Сделать коммит**

```powershell
git add -- src/scheduleStorage.ts src/scheduleStorage.test.ts src/scheduleStorage.local.test.ts
git commit -m "Persist lesson duration and fixed prices"
```

### Task 3: Схема Supabase и серверная защита интервалов

**Files:**
- Modify: `supabase/schema.sql`
- Modify: `README.md`

**Interfaces:**
- Consumes: `duration_minutes` (`60 | 90`) и `base_price_kopecks` (`integer >= 0`) из storage payload.
- Produces: идемпотентное обновление старой схемы, backfill цены и trigger error codes `lesson_out_of_bounds` / `lesson_time_conflict`.

- [ ] **Step 1: Добавить идемпотентную миграцию столбцов**

В `create table public.lessons` сразу добавить столбцы `duration_minutes smallint not null default 60` и `base_price_kopecks integer not null default 0`. После создания таблицы `public.students` добавить идемпотентный блок для уже существующих проектов:

```sql
do $$
declare
  has_duration_minutes boolean;
  has_base_price_kopecks boolean;
begin
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'lessons' and column_name = 'duration_minutes'
  ) into has_duration_minutes;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'lessons' and column_name = 'base_price_kopecks'
  ) into has_base_price_kopecks;

  if not has_duration_minutes then
    alter table public.lessons add column duration_minutes smallint not null default 60;
  end if;

  if not has_base_price_kopecks then
    alter table public.lessons add column base_price_kopecks integer;

    update public.lessons as lesson
    set base_price_kopecks = student.price_per_lesson * 100
    from public.students as student
    where student.subject = lesson.subject
      and trim(concat_ws(' ', student.first_name, student.last_name)) = trim(lesson.student);

    update public.lessons set base_price_kopecks = 0 where base_price_kopecks is null;
    alter table public.lessons alter column base_price_kopecks set default 0;
    alter table public.lessons alter column base_price_kopecks set not null;
  end if;
end;
$$;
```

Для свежей базы столбцы уже существуют и блок ничего не меняет. Для старой базы условие по наличию столбца гарантирует, что повторный запуск схемы не перезапишет уже зафиксированные цены.

- [ ] **Step 2: Добавить ограничения данных**

Сначала удалить одноимённые ограничения, затем создать:

```sql
alter table public.lessons
add constraint lessons_duration_minutes_check check (duration_minutes in (60, 90));

alter table public.lessons
add constraint lessons_base_price_kopecks_check check (base_price_kopecks >= 0);
```

- [ ] **Step 3: Добавить серверную проверку времени**

Создать `public.validate_lesson_interval()` и trigger:

```sql
create or replace function public.validate_lesson_interval()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  lesson_start timestamp;
  lesson_end timestamp;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.lesson_date::text, 0));

  lesson_start := new.lesson_date + new.lesson_time;
  lesson_end := lesson_start + make_interval(mins => new.duration_minutes);

  if lesson_end > new.lesson_date + time '21:00' then
    raise exception using errcode = 'P0001', message = 'lesson_out_of_bounds';
  end if;

  if exists (
    select 1
    from public.lessons as existing
    where existing.lesson_date = new.lesson_date
      and existing.id <> new.id
      and lesson_start < existing.lesson_date + existing.lesson_time + make_interval(mins => existing.duration_minutes)
      and existing.lesson_date + existing.lesson_time < lesson_end
  ) then
    raise exception using errcode = '23P01', message = 'lesson_time_conflict';
  end if;

  return new;
end;
$$;

drop trigger if exists lessons_validate_interval on public.lessons;

create trigger lessons_validate_interval
before insert or update of lesson_date, lesson_time, duration_minutes
on public.lessons
for each row
execute function public.validate_lesson_interval();
```

Существующие строки не удалять и не изменять сверх backfill новых полей.

- [ ] **Step 4: Добавить инструкции применения и проверки**

В `README.md` указать, что существующему проекту нужно повторно выполнить обновлённый `supabase/schema.sql` в SQL Editor до публикации клиента. Добавить две read-only проверки:

```sql
select duration_minutes, base_price_kopecks, count(*)
from public.lessons
group by duration_minutes, base_price_kopecks;

select id, lesson_date, lesson_time, duration_minutes
from public.lessons
where lesson_date + lesson_time + make_interval(mins => duration_minutes) > lesson_date + time '21:00';
```

- [ ] **Step 5: Проверить SQL статически и просмотреть diff**

Run:

```powershell
rg -n "duration_minutes|base_price_kopecks|validate_lesson_interval|pg_advisory_xact_lock|lesson_time_conflict" supabase/schema.sql README.md
git diff --check -- supabase/schema.sql README.md
```

Expected: все пять понятий присутствуют; `git diff --check` завершается с exit code 0. Удалённый Supabase в этом шаге не изменяется.

- [ ] **Step 6: Сделать коммит**

```powershell
git add -- supabase/schema.sql README.md
git commit -m "Add database rules for lesson intervals"
```

### Task 4: Создание, редактирование, перенос и серии

**Files:**
- Modify: `src/App.tsx`
- Create: `src/App.lessonEditing.test.tsx`

**Interfaces:**
- Consumes: функции `lessonRules.ts`, новые поля `Lesson`, `saveLessons()` из storage.
- Produces: переключатель длительности, снимок цены при выборе ученика, клиентская проверка конфликтов и атомарное создание серии.

- [ ] **Step 1: Написать падающие UI-тесты формы**

В `src/App.lessonEditing.test.tsx` использовать `happy-dom`, `createRoot()` и partial mock `scheduleStorage`, в котором `loadLessons`, `loadStudents`, `saveLessons` и `saveLesson` управляются через hoisted `vi.fn()`. Реальный `addDays()` оставить из `importOriginal`, а `getTodayIso()` вернуть как `() => '2026-08-10'`, чтобы даты теста не зависели от календаря запуска.

Проверить три поведения:

```ts
it('creates a 90 minute lesson with the selected student price snapshot', async () => {
  // Открыть первую пустую slot, выбрать ученика с pricePerLesson: 325,
  // выбрать radio value="90" и отправить форму.
  expect(storageMocks.saveLessons).toHaveBeenCalledWith([
    expect.objectContaining({ durationMinutes: 90, basePriceKopecks: 32_500 }),
  ]);
});

it('keeps the saved price when only duration changes', async () => {
  // Открыть существующий урок с basePriceKopecks: 30_000 при текущем тарифе ученика 400.
  // Изменить только длительность на 90 и сохранить.
  expect(storageMocks.saveLessons).toHaveBeenCalledWith([
    expect.objectContaining({ durationMinutes: 90, basePriceKopecks: 30_000 }),
  ]);
});

it('rejects a whole recurring series and lists all conflicting dates', async () => {
  // В loadLessons вернуть конфликты на двух будущих датах, создать weekly series.
  expect(storageMocks.saveLessons).not.toHaveBeenCalled();
  expect(container.querySelector('.lesson-editor-error')?.textContent).toContain('10.08.2026');
  expect(container.querySelector('.lesson-editor-error')?.textContent).toContain('17.08.2026');
});
```

Хелперы теста должны искать элементы по устойчивым селекторам `.slot`, `.lesson-modal`, `input[name="lesson-duration"]` и `input[name="lesson-repeat"]`, а не по внутренней структуре иконок.

- [ ] **Step 2: Запустить UI-тест и подтвердить падение**

Run: `npm.cmd test -- src/App.lessonEditing.test.tsx`

Expected: FAIL because duration controls and `lesson-editor-error` do not exist and saved lessons lack snapshots.

- [ ] **Step 3: Добавить состояние формы и выбор длительности**

В `createEmptyLesson()` добавить:

```ts
durationMinutes: 60,
basePriceKopecks: 0,
```

Добавить `lessonEditorError` state, очищать его в `openEditor()` и `closeEditor()`. В форме добавить radio group:

```tsx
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
```

- [ ] **Step 4: Фиксировать цену при выборе ученика**

Создать helper в `App.tsx`, который находит выбранного ученика по предмету и отображаемому имени и возвращает `pricePerLesson * 100`. Обработчик выбора ученика должен обновлять одновременно `student` и `basePriceKopecks`.

При открытии существующего урока использовать сохранённый `basePriceKopecks`. При смене предмета сбрасывать ученика и снимок цены в `0`; последующий выбор ученика устанавливает новый снимок.

- [ ] **Step 5: Проверять границу и конфликты до изменения состояния**

До optimistic update сформировать полный `normalizedLessons`, включая:

```ts
durationMinutes: draft.durationMinutes,
basePriceKopecks: draft.basePriceKopecks,
```

Если любой урок не проходит `isLessonWithinSchedule()`, оставить modal открытым и установить `lessonEditorError` с границей `21:00`.

Вызвать `findLessonConflicts(normalizedLessons, lessons)`. Сгруппировать результат по кандидатам и вывести уникальные даты/время через `dateFormatter`; при наличии конфликтов ничего не сохранять.

- [ ] **Step 6: Сохранять серию одним запросом**

Заменить цикл `for ... await saveLessonToStorage(lesson)` на:

```ts
await saveLessons(normalizedLessons);
```

Удалить ставший неиспользуемым импорт `saveLesson as saveLessonToStorage`. Для одиночного урока также использовать массив из одного элемента. Закрывать modal после прохождения клиентских проверок. При server error откатывать optimistic state; сообщения `lesson_out_of_bounds` и `lesson_time_conflict` преобразовывать в конкретный русский текст.

- [ ] **Step 7: Проверять перенос теми же правилами**

В `moveLesson()` создавать кандидат через `{ ...lesson, date, time }`, затем вызывать `isLessonWithinSchedule()` и `findLessonConflicts([candidate], lessons)`. При ошибке не менять `lessons`, установить `statusMessage`; при успехе сохранять неизменные `durationMinutes` и `basePriceKopecks`.

- [ ] **Step 8: Запустить тесты формы и правил**

Run: `npm.cmd test -- src/App.lessonEditing.test.tsx src/lessonRules.test.ts`

Expected: PASS; три UI-сценария и пять domain-сценариев зелёные.

- [ ] **Step 9: Сделать коммит**

```powershell
git add -- src/App.tsx src/App.lessonEditing.test.tsx
git commit -m "Add 90 minute lesson editing and conflict checks"
```

### Task 5: Карточки длительности и недельные суммы

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Create: `src/App.lessonDisplay.test.tsx`

**Interfaces:**
- Consumes: `getLessonEndTime()`, `getLessonTotalPriceKopecks()`, `formatPriceKopecks()`.
- Produces: карточка высотой 100% или 150%, интервал времени и сумма с копейками; корректный недельный итог.

- [ ] **Step 1: Написать падающий UI-тест карточки и недельной суммы**

В `src/App.lessonDisplay.test.tsx` отрисовать приложение с двумя уроками одного ученика:

```ts
const lessons: Lesson[] = [
  lesson({ id: 'hour', time: '10:00', durationMinutes: 60, basePriceKopecks: 32_500 }),
  lesson({ id: 'long', time: '12:30', durationMinutes: 90, basePriceKopecks: 32_500 }),
];
```

После включения показа цен проверить:

```ts
const longCard = container.querySelector<HTMLElement>('[data-lesson-id="long"]');
expect(longCard?.style.getPropertyValue('--lesson-height')).toBe('150%');
expect(longCard?.textContent).toContain('12:30–14:00');
expect(longCard?.textContent).toContain('487,50 моры');
expect(container.querySelector('.week-summary')?.textContent).toContain('812,50 моры');
```

Добавить `data-lesson-id={lesson.id}` к карточке как стабильный пользовательский идентификатор теста и диагностики.

- [ ] **Step 2: Запустить display-тест и подтвердить падение**

Run: `npm.cmd test -- src/App.lessonDisplay.test.tsx`

Expected: FAIL because the card has fixed height, shows only the start time and uses the current student price.

- [ ] **Step 3: Перевести цены на снимки уроков**

Удалить `lessonPricesByStudent` и `getLessonPrice()`. Недельную сумму считать так:

```ts
const currentWeekLessonsTotalKopecks = useMemo(
  () => currentWeekLessons.reduce((total, lesson) => total + getLessonTotalPriceKopecks(lesson), 0),
  [currentWeekLessons],
);
```

Для карточки использовать `formatPriceKopecks(getLessonTotalPriceKopecks(lesson))`, а для сводки — `formatPriceKopecks(currentWeekLessonsTotalKopecks)`.

- [ ] **Step 4: Добавить интервал и CSS-высоту**

В style карточки передавать две переменные:

```tsx
style={{
  '--lesson-offset': `${(getMinuteOffset(lesson.time) / 60) * 100}%`,
  '--lesson-height': `${(lesson.durationMinutes / 60) * 100}%`,
} as CSSProperties}
```

Текст времени заменить на:

```tsx
{lesson.time}–{getLessonEndTime(lesson)}
```

В `src/styles.css` изменить высоту:

```css
.lesson-card {
  height: calc(var(--lesson-height, 100%) - 8px);
}
```

Сохранить `overflow: hidden`, чтобы 90-минутная карточка не раздувала содержимое, и проверить stacking над следующей строкой календаря.

- [ ] **Step 5: Запустить display-тест и ценовой регрессионный тест**

Run: `npm.cmd test -- src/App.lessonDisplay.test.tsx src/App.price.test.tsx`

Expected: PASS; длинная карточка имеет `150%`, показывает `12:30–14:00` и `487,50 моры`, недельный итог равен `812,50 моры`.

- [ ] **Step 6: Сделать коммит**

```powershell
git add -- src/App.tsx src/styles.css src/App.lessonDisplay.test.tsx
git commit -m "Render lesson duration and proportional prices"
```

### Task 6: Полная проверка и ручной smoke test

**Files:**
- Modify only if a verification failure identifies a feature defect.

**Interfaces:**
- Consumes: все изменения Tasks 0–5.
- Produces: проверенная локальная сборка, готовая к применению SQL и публикации.

- [ ] **Step 1: Запустить полный набор тестов**

Run: `npm.cmd test`

Expected: все test files и tests PASS, отсутствуют warnings React `act()` и необработанные promise rejections.

- [ ] **Step 2: Запустить production-сборку**

Run: `npm.cmd run build`

Expected: TypeScript и Vite завершаются с exit code 0.

- [ ] **Step 3: Запустить локальный сервер**

Run: `npm.cmd run dev`

Открыть `http://127.0.0.1:5173` и проверить:

1. Создание часового урока с ценой 325 показывает `325 моры`.
2. Создание полуторачасового урока с ценой 325 показывает `487,50 моры` и карточку высотой 1,5 строки.
3. Изменение цены ученика не меняет две созданные карточки.
4. Урок `19:30–21:00` сохраняется, `20:00–21:30` отклоняется.
5. Урок поверх существующего интервала отклоняется; урок ровно после него сохраняется.
6. Конфликтная серия показывает даты и не создаёт ни одного занятия.
7. Перенос сохраняет длительность и цену; конфликтный перенос откатывается.

- [ ] **Step 4: Проверить рабочее дерево и итоговый diff**

Run:

```powershell
git status --short
git log --oneline -7
```

Expected: нет незакоммиченных feature-файлов; `.superpowers/` не отображается; история содержит отдельные коммиты цены, правил, хранения, SQL, редактирования и отображения.

- [ ] **Step 5: Зафиксировать только исправления, найденные полной проверкой**

Если Step 1–3 потребовали изменения production-кода, сначала добавить регрессионный тест, увидеть его корректное падение, внести минимальное исправление и выполнить:

```powershell
git add -- src/App.tsx src/styles.css src/types.ts src/lessonRules.ts src/lessonRules.test.ts src/scheduleStorage.ts src/scheduleStorage.test.ts src/scheduleStorage.local.test.ts src/App.lessonEditing.test.tsx src/App.lessonDisplay.test.tsx supabase/schema.sql README.md
git commit -m "Fix lesson duration verification findings"
```

Если исправлений не было, дополнительный коммит не создавать.

## Deployment Handoff

После локальной проверки пользователь выполняет обновлённый `supabase/schema.sql` в Supabase SQL Editor. Затем нужно запустить две read-only проверки из `README.md` и только после успешного результата публиковать новую клиентскую сборку. До применения SQL нельзя выкладывать клиент: его запросы уже будут ожидать `duration_minutes` и `base_price_kopecks`.
