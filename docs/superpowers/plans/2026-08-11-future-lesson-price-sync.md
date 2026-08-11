# Future Lesson Price Synchronization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep historical lesson prices fixed while automatically correcting every not-yet-started lesson to the selected student's current tariff, including existing future lessons with stale or zero prices.

**Architecture:** Add a small pure domain module that compares lesson start times in the browser's local time and resolves student tariffs without writing data. `App` will use that module after complete editor data refreshes, after student price changes, and immediately before lesson persistence; existing batch `saveLessons()` remains the only lesson write path.

**Tech Stack:** React 18, TypeScript, Vitest with happy-dom, existing Supabase/local-storage adapters.

## Global Constraints

- A lesson whose start is earlier than or equal to the current local minute is historical; its `basePriceKopecks` must not change.
- A lesson starting after the current local minute must use the matched student's current `pricePerLesson * 100`.
- Match students by subject and full displayed name, following the existing application rule.
- If no student is matched, preserve the lesson price; absence of a match must never create a zero price.
- Initial repair runs only after both datasets and editor access are available; readonly users never write.
- Persist only changed lessons in one existing `saveLessons()` batch.
- A failed background save shows an error and must not create an automatic retry loop; a manual refresh may retry.
- Do not change the Supabase schema, add server triggers, add dependencies, or alter historical lesson prices.

---

## File Structure

- Create `src/lessonPriceSync.ts`: pure local-time and student-price reconciliation rules.
- Create `src/lessonPriceSync.test.ts`: deterministic domain tests for time boundaries, stale/zero prices, and missing students.
- Create `src/App.priceSync.test.tsx`: integration tests for initial repair, readonly behavior, retry/error behavior, tariff editing, and save-time revalidation.
- Modify `src/App.tsx`: coordinate complete refreshes, invoke reconciliation at the three approved boundaries, and display persistence errors.

### Task 1: Pure future-price reconciliation rules

**Files:**
- Create: `src/lessonPriceSync.ts`
- Create: `src/lessonPriceSync.test.ts`

**Interfaces:**
- Consumes: `Lesson`, `Student`, and `Subject` from `src/types.ts`.
- Produces: `isLessonUpcoming(lesson: Pick<Lesson, 'date' | 'time'>, now?: Date): boolean`.
- Produces: `getStudentBasePriceKopecks(students: Student[], subject: Subject, studentName: string): number | undefined`.
- Produces: `synchronizeUpcomingLessonPrice(lesson: Lesson, students: Student[], now?: Date): Lesson`.
- Produces: `collectFutureLessonPriceUpdates(lessons: Lesson[], students: Student[], now?: Date): Lesson[]`.

- [ ] **Step 1: Write failing local-time and price reconciliation tests**

Create `src/lessonPriceSync.test.ts` with explicit timestamps and helpers:

```ts
import { describe, expect, it } from 'vitest';
import {
  collectFutureLessonPriceUpdates,
  getStudentBasePriceKopecks,
  isLessonUpcoming,
  synchronizeUpcomingLessonPrice,
} from './lessonPriceSync';
import type { Lesson, Student } from './types';

const maryam: Student = {
  id: 'student-maryam',
  firstName: 'Марьям',
  lastName: '',
  subject: 'english',
  pricePerLesson: 350,
};

function lesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: 'lesson-1',
    student: 'Марьям',
    subject: 'english',
    date: '2026-08-11',
    time: '12:00',
    durationMinutes: 60,
    basePriceKopecks: 32_500,
    note: '',
    ...overrides,
  };
}

describe('future lesson price synchronization', () => {
  const now = new Date(2026, 7, 11, 12, 0, 30);

  it('treats the current minute and earlier starts as historical', () => {
    expect(isLessonUpcoming(lesson({ time: '11:59' }), now)).toBe(false);
    expect(isLessonUpcoming(lesson({ time: '12:00' }), now)).toBe(false);
    expect(isLessonUpcoming(lesson({ time: '12:01' }), now)).toBe(true);
  });

  it('resolves a matched student price in kopecks', () => {
    expect(getStudentBasePriceKopecks([maryam], 'english', 'Марьям')).toBe(35_000);
    expect(getStudentBasePriceKopecks([maryam], 'physics', 'Марьям')).toBeUndefined();
  });

  it('updates stale and zero future prices but preserves history', () => {
    const lessons = [
      lesson({ id: 'past', time: '11:00', basePriceKopecks: 32_500 }),
      lesson({ id: 'stale', time: '13:00', basePriceKopecks: 32_500 }),
      lesson({ id: 'zero', time: '14:00', basePriceKopecks: 0 }),
    ];

    expect(collectFutureLessonPriceUpdates(lessons, [maryam], now)).toEqual([
      expect.objectContaining({ id: 'stale', basePriceKopecks: 35_000 }),
      expect.objectContaining({ id: 'zero', basePriceKopecks: 35_000 }),
    ]);
    expect(synchronizeUpcomingLessonPrice(lessons[0], [maryam], now)).toBe(lessons[0]);
  });

  it('preserves a future lesson when no student matches', () => {
    const unmatched = lesson({ student: 'Неизвестный ученик', time: '13:00', basePriceKopecks: 12_300 });
    expect(synchronizeUpcomingLessonPrice(unmatched, [maryam], now)).toBe(unmatched);
    expect(collectFutureLessonPriceUpdates([unmatched], [maryam], now)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the domain test and confirm the RED state**

Run: `npm.cmd test -- src/lessonPriceSync.test.ts`

Expected: FAIL because `./lessonPriceSync` and its exports do not exist.

- [ ] **Step 3: Implement the smallest pure reconciliation module**

Create `src/lessonPriceSync.ts`:

```ts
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
  const normalizedPrice = Number.isFinite(price) && price > 0 ? Math.round(price) : 0;
  return normalizedPrice * 100;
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
```

- [ ] **Step 4: Run focused and domain-adjacent tests**

Run: `npm.cmd test -- src/lessonPriceSync.test.ts src/lessonRules.test.ts`

Expected: PASS with all tests in both files green.

- [ ] **Step 5: Commit the domain rule**

```powershell
git add -- src/lessonPriceSync.ts src/lessonPriceSync.test.ts
git commit -m "Add future lesson price reconciliation"
```

### Task 2: Automatic repair after complete editor refreshes

**Files:**
- Create: `src/App.priceSync.test.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `collectFutureLessonPriceUpdates()` from Task 1 and existing `saveLessons(lessons: Lesson[]): Promise<Lesson[]>`.
- Produces: `refreshEverything(): Promise<void>` as the coordinated full-refresh boundary and an editor-only reconciliation effect keyed by a successful full-refresh revision.
- Produces: visible status text `Не удалось обновить цены будущих уроков. Обнови данные, чтобы повторить попытку.` on background persistence failure.

- [ ] **Step 1: Add failing integration tests for initial repair and readonly access**

Create `src/App.priceSync.test.tsx` using the existing `App.theme.test.tsx` auth/access mock pattern. Include `loadLessons`, `loadStudents`, `saveLessons`, and `saveStudent` mocks. Set the clock explicitly and render an authenticated session:

```ts
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 7, 11, 12, 0, 30));
  authMocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'editor-1' } } } });
  accessMocks.loadCurrentAccessLevel.mockResolvedValue('editor');
  storageMocks.loadStudents.mockResolvedValue([maryam]);
  storageMocks.loadLessons.mockResolvedValue([
    lesson({ id: 'past', time: '11:00', basePriceKopecks: 32_500 }),
    lesson({ id: 'stale', time: '13:00', basePriceKopecks: 32_500 }),
    lesson({ id: 'zero', time: '14:00', basePriceKopecks: 0 }),
  ]);
  storageMocks.saveLessons.mockImplementation(async (saved: Lesson[]) => saved);
});

it('repairs only changed future lessons in one batch after editor data loads', async () => {
  await renderApp();

  await vi.waitFor(() => {
    expect(storageMocks.saveLessons).toHaveBeenCalledTimes(1);
  });
  expect(storageMocks.saveLessons).toHaveBeenCalledWith([
    expect.objectContaining({ id: 'stale', basePriceKopecks: 35_000 }),
    expect.objectContaining({ id: 'zero', basePriceKopecks: 35_000 }),
  ]);
});

it('does not repair prices for a readonly user', async () => {
  accessMocks.loadCurrentAccessLevel.mockResolvedValue('readonly');
  await renderApp();
  await vi.waitFor(() => expect(storageMocks.loadLessons).toHaveBeenCalled());
  expect(storageMocks.saveLessons).not.toHaveBeenCalled();
});
```

Restore real timers in `afterEach()` and keep the existing React `act()` cleanup pattern.

- [ ] **Step 2: Run the new integration file and confirm the RED state**

Run: `npm.cmd test -- src/App.priceSync.test.tsx`

Expected: FAIL because `App` loads both resources separately and never saves reconciled future lessons.

- [ ] **Step 3: Coordinate full refresh completion in `App`**

In `src/App.tsx`:

1. Import `collectFutureLessonPriceUpdates`.
2. Add `const [priceSyncRevision, setPriceSyncRevision] = useState(0);`.
3. Make `refreshLessons()` and `refreshStudents()` return `true` on successful load and `false` on failure, while preserving their current UI error behavior.
4. Replace `refreshEverything()` with:

```ts
async function refreshEverything() {
  const [lessonsLoaded, studentsLoaded] = await Promise.all([
    refreshLessons(),
    refreshStudents(),
  ]);

  if (lessonsLoaded && studentsLoaded) {
    setPriceSyncRevision((revision) => revision + 1);
  }
}
```

5. In the authenticated loading effect and online focus handler, call only `void refreshEverything()` instead of starting the two refresh functions independently.

The successful revision is the only automatic retry trigger; ordinary `students` input state changes must not start background persistence.

- [ ] **Step 4: Add the editor-only reconciliation effect**

Add a small state merge helper inside `App` or immediately above it:

```ts
function mergeLessonUpdates(currentLessons: Lesson[], updates: Lesson[]) {
  const updatesById = new Map(updates.map((lesson) => [lesson.id, lesson]));
  return sortLessons(currentLessons.map((lesson) => updatesById.get(lesson.id) ?? lesson));
}
```

Then add the effect with dependencies limited to the approved full-refresh boundary and access state:

```ts
useEffect(() => {
  if (!isEditor || priceSyncRevision === 0) {
    return;
  }

  const priceUpdates = collectFutureLessonPriceUpdates(lessons, students);
  if (!priceUpdates.length) {
    return;
  }

  let isCurrent = true;
  setLessons((currentLessons) => mergeLessonUpdates(currentLessons, priceUpdates));

  void saveLessons(priceUpdates).catch(() => {
    if (isCurrent) {
      setStatusMessage('Не удалось обновить цены будущих уроков. Обнови данные, чтобы повторить попытку.');
    }
  });

  return () => {
    isCurrent = false;
  };
}, [isEditor, priceSyncRevision]);
```

Do not add `lessons` or `students` to this dependency list: the revision is deliberately produced only after both completed loads, and input edits must not trigger writes before their own save succeeds.

- [ ] **Step 5: Add a failing error-and-manual-retry test**

Extend `src/App.priceSync.test.tsx`:

```ts
it('shows a sync error without looping and retries after manual refresh', async () => {
  storageMocks.saveLessons
    .mockRejectedValueOnce(new Error('offline'))
    .mockImplementationOnce(async (saved: Lesson[]) => saved);

  await renderApp();
  await vi.waitFor(() => {
    expect(container.querySelector('.status-message')?.textContent)
      .toContain('Не удалось обновить цены будущих уроков');
  });
  expect(storageMocks.saveLessons).toHaveBeenCalledTimes(1);

  const refreshButton = container.querySelector<HTMLButtonElement>(
    '.calendar-toolbar .small-icon-button',
  );
  await act(async () => refreshButton?.click());
  await vi.waitFor(() => expect(storageMocks.saveLessons).toHaveBeenCalledTimes(2));
});
```

The mocked reload must continue returning the original stale lesson so that the manual refresh has something to retry.

- [ ] **Step 6: Run the integration and regression tests**

Run: `npm.cmd test -- src/App.priceSync.test.tsx src/App.theme.test.tsx src/App.workspaceScaling.test.tsx`

Expected: PASS; no readonly write, no automatic loop, and exactly one batch per successful full refresh with mismatches.

- [ ] **Step 7: Commit automatic repair**

```powershell
git add -- src/App.tsx src/App.priceSync.test.tsx
git commit -m "Repair future lesson prices after refresh"
```

### Task 3: Synchronize tariff edits and revalidate lesson saves

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/App.priceSync.test.tsx`
- Modify: `src/App.lessonEditing.test.tsx`

**Interfaces:**
- Consumes: `getStudentBasePriceKopecks()`, `synchronizeUpcomingLessonPrice()`, and `collectFutureLessonPriceUpdates()` from Task 1.
- Produces: student-price saves that update matching future lessons only after the student record succeeds.
- Produces: lesson saves whose `basePriceKopecks` is recalculated for every not-yet-started candidate immediately before `saveLessons()`.

- [ ] **Step 1: Write a failing tariff-edit synchronization test**

Add a helper to `src/App.priceSync.test.tsx` that opens the student manager, changes the matching numeric input, and blurs it inside `act()`. Configure the student save mock to make subsequent reloads return the saved value:

```ts
storageMocks.saveStudent.mockImplementation(async (saved: Student) => {
  storageMocks.loadStudents.mockResolvedValue([saved]);
  return saved;
});

it('updates matching future lessons after the student price is saved', async () => {
  storageMocks.loadStudents.mockResolvedValue([{ ...maryam, pricePerLesson: 325 }]);
  storageMocks.loadLessons.mockResolvedValue([
    lesson({ id: 'past', time: '11:00', basePriceKopecks: 32_500 }),
    lesson({ id: 'future', time: '13:00', basePriceKopecks: 32_500 }),
  ]);

  await renderApp();
  await changeStudentPrice('350');

  await vi.waitFor(() => expect(storageMocks.saveStudent).toHaveBeenCalled());
  expect(storageMocks.saveLessons).toHaveBeenCalledWith([
    expect.objectContaining({ id: 'future', basePriceKopecks: 35_000 }),
  ]);
  expect(storageMocks.saveLessons.mock.calls.flat(2)).not.toEqual(
    expect.arrayContaining([expect.objectContaining({ id: 'past', basePriceKopecks: 35_000 })]),
  );
});

it('keeps the saved tariff visible and reports a future-lesson batch failure', async () => {
  storageMocks.loadStudents.mockResolvedValue([{ ...maryam, pricePerLesson: 325 }]);
  storageMocks.loadLessons.mockResolvedValue([
    lesson({ id: 'future', time: '13:00', basePriceKopecks: 32_500 }),
  ]);
  storageMocks.saveLessons.mockRejectedValueOnce(new Error('offline'));

  await renderApp();
  await changeStudentPrice('350');

  await vi.waitFor(() => {
    expect(container.querySelector('.status-message')?.textContent)
      .toContain('Цена ученика сохранена, но не удалось обновить будущие уроки');
  });
  expect(storageMocks.saveStudent).toHaveBeenCalledWith(
    expect.objectContaining({ pricePerLesson: 350 }),
  );
  expect(document.body.querySelector<HTMLInputElement>('.student-price-field input')?.value)
    .toBe('350');
});
```

- [ ] **Step 2: Run the tariff-edit test and confirm the RED state**

Run: `npm.cmd test -- src/App.priceSync.test.tsx -t "updates matching future lessons"`

Expected: FAIL because `updateStudentPrice()` currently saves only the student.

- [ ] **Step 3: Synchronize future lessons after a successful student save**

In `updateStudentPrice()`:

1. Build `updatedStudents` once and use it for both optimistic state and lesson reconciliation.
2. Await `saveStudentToStorage(updatedStudent)` first.
3. Only after that succeeds, calculate `priceUpdates = collectFutureLessonPriceUpdates(lessons, updatedStudents)`.
4. Optimistically merge and batch-save those lessons.
5. If the lesson batch fails, keep the new student price and corrected UI state, and show:

```ts
'Цена ученика сохранена, но не удалось обновить будущие уроки. Обнови данные, чтобы повторить попытку.'
```

6. Preserve the existing rollback when the student record itself fails.

The central shape should be:

```ts
const updatedStudents = sortStudents(
  students.map((student) => student.id === studentId ? updatedStudent : student),
);
setStudents(updatedStudents);

try {
  await saveStudentToStorage(updatedStudent);
  const priceUpdates = collectFutureLessonPriceUpdates(lessons, updatedStudents);
  if (priceUpdates.length) {
    setLessons((currentLessons) => mergeLessonUpdates(currentLessons, priceUpdates));
    try {
      await saveLessons(priceUpdates);
    } catch {
      setStatusMessage('Цена ученика сохранена, но не удалось обновить будущие уроки. Обнови данные, чтобы повторить попытку.');
    }
  }
  await refreshStudents();
} catch {
  setStudents(previousStudents);
  setStatusMessage('Не удалось сохранить цену ученика. Попробуй ещё раз.');
}
```

- [ ] **Step 4: Write a failing save-time revalidation test**

In `src/App.priceSync.test.tsx`, create an empty schedule. Open an empty lesson slot and select Марьям while her price is `325`, then open the student manager programmatically, change her price to `350`, close only the student manager, and submit the still-open lesson form:

```ts
it('rechecks the selected student price immediately before saving a future lesson', async () => {
  storageMocks.loadLessons.mockResolvedValue([]);
  storageMocks.loadStudents.mockResolvedValue([{ ...maryam, pricePerLesson: 325 }]);
  await renderApp();

  const lessonForm = await openFutureLessonAndChooseStudent('Марьям');
  await changeStudentPrice('350');
  await closeStudentManager();
  await act(async () => {
    lessonForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });

  await vi.waitFor(() => {
    expect(storageMocks.saveLessons).toHaveBeenCalledWith([
      expect.objectContaining({ student: 'Марьям', basePriceKopecks: 35_000 }),
    ]);
  });
});
```

Keep the fake time earlier than the chosen future slot so this assertion tests the approved upcoming-lesson rule rather than the selection-time snapshot.

- [ ] **Step 5: Run the save-time test and confirm the RED state**

Run: `npm.cmd test -- src/App.priceSync.test.tsx -t "rechecks the selected student price"`

Expected: FAIL because the draft still contains `32_500` and `saveLesson()` currently persists it unchanged.

- [ ] **Step 6: Revalidate each normalized lesson candidate before persistence**

Replace the internal `getStudentBasePriceKopecks(subject, studentName)` helper with the imported Task 1 helper, passing `students` explicitly in `updateDraftStudent()`:

```ts
basePriceKopecks:
  getStudentBasePriceKopecks(students, draft.subject, student) ?? 0,
```

In `saveLesson()`, first build the same raw candidate lessons with their draft price, then synchronize each candidate at one captured instant:

```ts
const priceReferenceTime = new Date();
const normalizedLessons = rawLessons.map((lesson) =>
  synchronizeUpcomingLessonPrice(lesson, students, priceReferenceTime),
);
```

This preserves a historical lesson's stored price, refreshes every future member of a weekly series, and preserves the draft price if a student cannot be matched.

- [ ] **Step 7: Make the historical snapshot regression deterministic**

In `src/App.lessonEditing.test.tsx`, add this clock setup to `beforeEach()`:

```ts
vi.useFakeTimers();
vi.setSystemTime(new Date(2026, 7, 10, 10, 0, 30));
```

Add `vi.useRealTimers()` to `afterEach()`. The existing `keeps the saved price when only duration changes` lesson starts at `09:00`, so it is now explicitly historical while remaining visible in the mocked current week. Keep the assertion that its `basePriceKopecks` remains `30_000`.

- [ ] **Step 8: Run all price, editing, display, and storage tests**

Run:

```powershell
npm.cmd test -- src/lessonPriceSync.test.ts src/App.priceSync.test.tsx src/App.lessonEditing.test.tsx src/App.lessonDisplay.test.tsx src/App.price.test.tsx src/scheduleStorage.test.ts src/scheduleStorage.local.test.ts
```

Expected: PASS; future stale/zero prices synchronize and historical snapshots remain unchanged.

- [ ] **Step 9: Commit tariff and save-time synchronization**

```powershell
git add -- src/App.tsx src/App.priceSync.test.tsx src/App.lessonEditing.test.tsx
git commit -m "Synchronize prices when tariffs and lessons change"
```

### Task 4: Full verification and integration readiness

**Files:**
- Verify: all files changed in Tasks 1–3
- Verify: `docs/superpowers/specs/2026-08-11-future-lesson-price-sync-design.md`
- Verify: `docs/superpowers/plans/2026-08-11-future-lesson-price-sync.md`

**Interfaces:**
- Consumes: the complete price synchronization implementation.
- Produces: a clean, reviewed branch ready for the user's chosen integration method.

- [ ] **Step 1: Run the complete test suite**

Run: `npm.cmd test`

Expected: all test files and all tests pass.

- [ ] **Step 2: Build the production bundle**

Run: `npm.cmd run build`

Expected: TypeScript and Vite finish successfully and emit `dist/`.

- [ ] **Step 3: Check patch hygiene and scope**

Run:

```powershell
git diff --check
git status --short
git diff --stat main...HEAD
```

Expected: no whitespace errors; only the price-sync implementation, its tests, and approved docs are present.

- [ ] **Step 4: Review the behavior in the running application**

With editor data containing a future lesson whose stored price differs from its student's tariff:

1. Open the site and enable price display.
2. Confirm the future lesson and weekly total update to the current tariff after the first completed data load.
3. Confirm a past lesson still shows its saved historical price.
4. Change a student's tariff and confirm matching future lesson cards update without changing past cards.
5. Create a future lesson for that student and confirm it uses the new tariff rather than `0`.
6. Refresh once and confirm the corrected values remain persisted.

- [ ] **Step 5: Request final code review and address findings**

Review the branch against the approved design, with particular attention to accidental readonly writes, time-boundary comparisons, background-save loops, and partial failure handling. Any production-code fix must begin with a reproducing test.

- [ ] **Step 6: Finish the branch through the standard integration menu**

Use `superpowers:verification-before-completion`, then `superpowers:finishing-a-development-branch`. Do not push or publish without the user's explicit choice.
