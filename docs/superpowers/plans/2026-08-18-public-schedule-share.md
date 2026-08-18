# Public Schedule Share Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add one revocable, login-free link that shows the common weekly schedule in a fixed light, read-only view without prices, notes, student tariffs, or historical-week navigation.

**Architecture:** Keep the existing authenticated `App` unchanged as the editor boundary and select a separate `PublicScheduleView` from a hash route before auth initializes. Expose sanitized weekly data only through a token-validated Supabase `security definer` RPC, poll it every 15 seconds, and manage the single active token through editor-only RPCs.

**Tech Stack:** React 18, TypeScript, Vite, Supabase/PostgreSQL RLS and RPC, Vitest, happy-dom, existing CSS and Lucide icons.

## Global Constraints

- Use one common secret link for all students; no account or password is required.
- Use the hash route `#/schedule/<uuid>` so the token is not sent in normal HTTP requests or referrer headers.
- Show the student label exactly as stored, subject, date, start time, and duration only.
- Never return, load, render, persist, or log lesson prices, lesson notes, student tariffs, internal lesson IDs, or full student rows in public mode.
- Keep direct anonymous access to `lessons`, `students`, `user_roles`, and `schedule_shares` revoked.
- Keep the public view fixed to the light theme and do not render theme, price, student-manager, logout, or editing controls.
- Open on the current week, allow future-week navigation, and reject weeks before the current calendar week.
- Refresh the selected public week every `15_000` milliseconds while visible and immediately on focus, visibility restoration, and week changes.
- Preserve already rendered rows during transient refresh failures and ignore superseded responses.
- Rotation invalidates the old link immediately and leaves exactly one active link.
- Do not add dependencies or change existing authenticated editor/read-only behavior.

---

## File Structure

- Modify `supabase/schema.sql`: add the private share table and three narrowly granted RPC functions.
- Create `src/publicScheduleSchema.test.ts`: protect the SQL privilege, function, return-column, and rotation invariants.
- Create `src/publicScheduleRoute.ts`: parse the hash route without initializing application services.
- Create `src/publicScheduleRoute.test.ts`: cover normal, absent, malformed, and extra-path hashes.
- Create `src/publicScheduleStorage.ts`: define `PublicLesson`, load one sanitized week, and classify public load errors.
- Create `src/publicScheduleStorage.test.ts`: verify RPC inputs, safe mapping, and error classification.
- Create `src/RootApp.tsx`: choose public or authenticated mode before `App` mounts.
- Modify `src/main.tsx`: parse the route and force the public branch to light theme.
- Create `src/RootApp.test.tsx`: prove public mode bypasses authenticated `App`.
- Create `src/PublicScheduleView.tsx`: render the non-interactive public weekly grid and own refresh concurrency.
- Create `src/PublicScheduleView.test.tsx`: cover approved fields, forbidden controls/data, navigation, and error states.
- Create `src/PublicScheduleView.refresh.test.tsx`: cover polling, focus/visibility refresh, cleanup, and stale-response protection.
- Modify `src/styles.css`: add public-page, public-card, loading, unavailable, and responsive styles using existing palette variables.
- Create `src/scheduleShareStorage.ts`: retrieve/rotate the editor link and build its hash URL.
- Create `src/scheduleShareStorage.test.ts`: verify editor RPCs and URL construction.
- Create `src/ShareScheduleDialog.tsx`: display, copy, and rotate the active link.
- Create `src/ShareScheduleDialog.test.tsx`: cover loading, clipboard fallback, confirmation, rotation, and safe errors.
- Modify `src/App.tsx`: add the editor-only share action and dialog state.
- Create `src/App.shareSchedule.test.tsx`: verify editor visibility and read-only hiding without changing auth behavior.
- Modify `README.md`: document schema deployment and public-link verification.

### Task 1: Add the token-protected Supabase contract

**Files:**
- Modify: `supabase/schema.sql`
- Create: `src/publicScheduleSchema.test.ts`

**Interfaces:**
- Consumes: `public.lessons`, `public.current_user_access_level()`, `auth.uid()`, and Supabase roles `anon`/`authenticated`.
- Produces: `public.get_public_schedule_week(uuid, date)`, `public.get_or_create_public_schedule_share()`, and `public.rotate_public_schedule_share()`.

- [ ] **Step 1: Write failing schema contract tests**

Create `src/publicScheduleSchema.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const schema = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');

describe('public schedule SQL contract', () => {
  it('keeps the share table private and enforces one active token', () => {
    expect(schema).toMatch(/create table if not exists public\.schedule_shares\s*\([\s\S]*token uuid primary key default gen_random_uuid\(\)[\s\S]*revoked_at timestamptz/s);
    expect(schema).toMatch(/create unique index if not exists schedule_shares_one_active[\s\S]*where revoked_at is null;/s);
    expect(schema).toMatch(/alter table public\.schedule_shares enable row level security;/);
    expect(schema).toMatch(/revoke all on public\.schedule_shares from anon, authenticated;/);
  });

  it('exposes only the sanitized public week columns', () => {
    const publicFunction = schema.match(
      /create or replace function public\.get_public_schedule_week[\s\S]*?\$\$;/,
    )?.[0] ?? '';

    expect(publicFunction).toContain('student_label text');
    expect(publicFunction).toContain('subject text');
    expect(publicFunction).toContain('lesson_date date');
    expect(publicFunction).toContain('lesson_time time');
    expect(publicFunction).toContain('duration_minutes smallint');
    expect(publicFunction).not.toContain('base_price_kopecks');
    expect(publicFunction).not.toContain('note');
    expect(publicFunction).not.toContain('price_per_lesson');
    expect(publicFunction).not.toContain('lesson_id');
  });

  it('grants only the intended function entry points', () => {
    expect(schema).toMatch(/revoke execute on function public\.get_public_schedule_week\(uuid, date\) from public;/);
    expect(schema).toMatch(/grant execute on function public\.get_public_schedule_week\(uuid, date\) to anon, authenticated;/);
    expect(schema).toMatch(/grant execute on function public\.get_or_create_public_schedule_share\(\) to authenticated;/);
    expect(schema).toMatch(/grant execute on function public\.rotate_public_schedule_share\(\) to authenticated;/);
  });
});
```

- [ ] **Step 2: Run the schema tests and confirm RED**

Run: `npm.cmd test -- src/publicScheduleSchema.test.ts`

Expected: FAIL because `schedule_shares` and the three functions do not exist.

- [ ] **Step 3: Add the private share table and concurrency invariant**

Append the table near `user_roles` in `supabase/schema.sql`:

```sql
create table if not exists public.schedule_shares (
  token uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id),
  revoked_at timestamptz
);

create unique index if not exists schedule_shares_one_active
on public.schedule_shares ((true))
where revoked_at is null;

alter table public.schedule_shares enable row level security;
revoke all on public.schedule_shares from anon, authenticated;
```

Do not create an anon or authenticated table policy. The functions below are the only entry points.

- [ ] **Step 4: Add editor-only get/create and rotate functions**

Add both functions after `current_user_access_level()` so their dependency already exists:

```sql
create or replace function public.get_or_create_public_schedule_share()
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  active_token uuid;
begin
  if auth.uid() is null or public.current_user_access_level() <> 'editor' then
    raise exception using errcode = '42501', message = 'share_management_forbidden';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.schedule_shares.active', 0));

  select token into active_token
  from public.schedule_shares
  where revoked_at is null
  limit 1;

  if active_token is null then
    insert into public.schedule_shares (created_by)
    values (auth.uid())
    returning token into active_token;
  end if;

  return active_token;
end;
$$;

create or replace function public.rotate_public_schedule_share()
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  next_token uuid;
begin
  if auth.uid() is null or public.current_user_access_level() <> 'editor' then
    raise exception using errcode = '42501', message = 'share_management_forbidden';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.schedule_shares.active', 0));

  update public.schedule_shares
  set revoked_at = now()
  where revoked_at is null;

  insert into public.schedule_shares (created_by)
  values (auth.uid())
  returning token into next_token;

  return next_token;
end;
$$;
```

- [ ] **Step 5: Add the sanitized public week function**

Add:

```sql
create or replace function public.get_public_schedule_week(
  p_token uuid,
  p_week_start date
)
returns table (
  student_label text,
  subject text,
  lesson_date date,
  lesson_time time,
  duration_minutes smallint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if p_token is null
    or not exists (
      select 1
      from public.schedule_shares
      where token = p_token and revoked_at is null
    )
    or p_week_start is null
    or extract(isodow from p_week_start) <> 1
    or p_week_start < date_trunc('week', current_date)::date
  then
    raise exception using errcode = 'P0001', message = 'public_schedule_unavailable';
  end if;

  return query
  select
    lesson.student as student_label,
    lesson.subject,
    lesson.lesson_date,
    lesson.lesson_time,
    lesson.duration_minutes
  from public.lessons as lesson
  where lesson.lesson_date between p_week_start and p_week_start + 6
  order by lesson.lesson_date, lesson.lesson_time;
end;
$$;
```

- [ ] **Step 6: Lock down function privileges explicitly**

Append after the existing grants:

```sql
revoke execute on function public.get_or_create_public_schedule_share() from public;
revoke execute on function public.rotate_public_schedule_share() from public;
revoke execute on function public.get_public_schedule_week(uuid, date) from public;

grant execute on function public.get_or_create_public_schedule_share() to authenticated;
grant execute on function public.rotate_public_schedule_share() to authenticated;
grant execute on function public.get_public_schedule_week(uuid, date) to anon, authenticated;
```

- [ ] **Step 7: Run schema and existing access-control tests**

Run: `npm.cmd test -- src/publicScheduleSchema.test.ts src/accessControl.test.ts`

Expected: PASS; static contracts confirm the narrow return shape and explicit grants.

- [ ] **Step 8: Commit the database contract**

```powershell
git add -- supabase/schema.sql src/publicScheduleSchema.test.ts
git commit -m "Add protected public schedule RPCs"
```

### Task 2: Add public route selection and the sanitized storage boundary

**Files:**
- Create: `src/publicScheduleRoute.ts`
- Create: `src/publicScheduleRoute.test.ts`
- Create: `src/publicScheduleStorage.ts`
- Create: `src/publicScheduleStorage.test.ts`
- Create: `src/RootApp.tsx`
- Create: `src/RootApp.test.tsx`
- Modify: `src/main.tsx`

**Interfaces:**
- Produces: `parsePublicScheduleRoute(hash: string): PublicScheduleRoute`.
- Produces: `PublicLesson` and `loadPublicScheduleWeek(token: string, weekStart: string): Promise<PublicLesson[]>`.
- Produces: `RootApp({ route, initialTheme })`, which mounts exactly one application branch.

- [ ] **Step 1: Write failing route parser tests**

Create `src/publicScheduleRoute.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parsePublicScheduleRoute } from './publicScheduleRoute';

const token = '123e4567-e89b-42d3-a456-426614174000';

describe('public schedule route', () => {
  it('keeps ordinary hashes in authenticated app mode', () => {
    expect(parsePublicScheduleRoute('')).toEqual({ mode: 'authenticated' });
    expect(parsePublicScheduleRoute('#settings')).toEqual({ mode: 'authenticated' });
  });

  it('extracts one canonical schedule UUID', () => {
    expect(parsePublicScheduleRoute(`#/schedule/${token}`)).toEqual({ mode: 'public', token });
  });

  it('keeps malformed public routes in public unavailable mode', () => {
    expect(parsePublicScheduleRoute('#/schedule/not-a-token')).toEqual({ mode: 'public', token: null });
    expect(parsePublicScheduleRoute(`#/schedule/${token}/extra`)).toEqual({ mode: 'public', token: null });
  });
});
```

- [ ] **Step 2: Write failing sanitized-storage tests**

Create `src/publicScheduleStorage.test.ts` with a hoisted Supabase `rpc` mock. Assert:

```ts
supabaseMocks.rpc.mockResolvedValue({
  data: [{
    student_label: 'Катя 1',
    subject: 'physics',
    lesson_date: '2026-08-24',
    lesson_time: '16:00:00',
    duration_minutes: 90,
  }],
  error: null,
});

await expect(loadPublicScheduleWeek(token, '2026-08-24')).resolves.toEqual([{
  studentLabel: 'Катя 1',
  subject: 'physics',
  date: '2026-08-24',
  time: '16:00',
  durationMinutes: 90,
}]);
expect(supabaseMocks.rpc).toHaveBeenCalledWith('get_public_schedule_week', {
  p_token: token,
  p_week_start: '2026-08-24',
});
```

Also assert that an RPC error containing `public_schedule_unavailable` throws `PublicScheduleUnavailableError`, while any other RPC error throws `PublicScheduleLoadError` whose message is exactly `Не удалось загрузить расписание` and excludes the backend message.

- [ ] **Step 3: Run route and storage tests and confirm RED**

Run: `npm.cmd test -- src/publicScheduleRoute.test.ts src/publicScheduleStorage.test.ts`

Expected: FAIL because both modules are missing.

- [ ] **Step 4: Implement the route parser**

Create `src/publicScheduleRoute.ts`:

```ts
const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const PUBLIC_PREFIX = '#/schedule/';
const PUBLIC_ROUTE = new RegExp(`^#/schedule/(${UUID_PATTERN})$`, 'i');

export type PublicScheduleRoute =
  | { mode: 'authenticated' }
  | { mode: 'public'; token: string | null };

export function parsePublicScheduleRoute(hash: string): PublicScheduleRoute {
  if (!hash.startsWith(PUBLIC_PREFIX)) {
    return { mode: 'authenticated' };
  }

  const match = hash.match(PUBLIC_ROUTE);
  return { mode: 'public', token: match?.[1].toLowerCase() ?? null };
}
```

- [ ] **Step 5: Implement the narrow public storage module**

Create `src/publicScheduleStorage.ts` with the exact public type and errors:

```ts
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

  const { data, error } = await supabase.rpc('get_public_schedule_week', {
    p_token: token,
    p_week_start: weekStart,
  });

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
```

- [ ] **Step 6: Write the failing root-boundary test**

Create `src/RootApp.test.tsx` in happy-dom. Mock `./App` and `./PublicScheduleView` with components that render unique markers. Render `RootApp` once with `{ mode: 'authenticated' }`, then with `{ mode: 'public', token }`. Assert only the selected marker exists and the public mock receives the token. Render `{ mode: 'public', token: null }` and assert the public branch still mounts so malformed public links never show login.

- [ ] **Step 7: Implement root selection before auth initialization**

Create `src/RootApp.tsx`:

```tsx
import { App } from './App';
import { PublicScheduleView } from './PublicScheduleView';
import type { PublicScheduleRoute } from './publicScheduleRoute';
import type { Theme } from './theme';

export function RootApp({ route, initialTheme }: { route: PublicScheduleRoute; initialTheme: Theme }) {
  return route.mode === 'public'
    ? <PublicScheduleView token={route.token} />
    : <App initialTheme={initialTheme} />;
}
```

Temporarily create `src/PublicScheduleView.tsx` as a minimal unavailable/loading shell exporting `PublicScheduleView({ token }: { token: string | null })`; Task 3 replaces its body. Do not import auth or `scheduleStorage` from this file.

Modify `src/main.tsx` so route parsing precedes theme application:

```tsx
const route = parsePublicScheduleRoute(window.location.hash);
const initialTheme = route.mode === 'public' ? 'light' : readStoredTheme();
applyTheme(initialTheme);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootApp route={route} initialTheme={initialTheme} />
  </React.StrictMode>,
);
```

- [ ] **Step 8: Run boundary tests**

Run: `npm.cmd test -- src/publicScheduleRoute.test.ts src/publicScheduleStorage.test.ts src/RootApp.test.tsx src/App.theme.test.tsx`

Expected: PASS; existing authenticated theme behavior remains green.

- [ ] **Step 9: Commit the public boundary**

```powershell
git add -- src/publicScheduleRoute.ts src/publicScheduleRoute.test.ts src/publicScheduleStorage.ts src/publicScheduleStorage.test.ts src/RootApp.tsx src/RootApp.test.tsx src/PublicScheduleView.tsx src/main.tsx
git commit -m "Add isolated public schedule boundary"
```

### Task 3: Build the fixed-light public weekly view

**Files:**
- Modify: `src/PublicScheduleView.tsx`
- Create: `src/PublicScheduleView.test.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `PublicLesson`, `loadPublicScheduleWeek(token, weekStart)`, and optional injected `now`/`loadWeek` test seams.
- Produces: a non-interactive weekly schedule with current/future navigation and safe first-load/error states.

- [ ] **Step 1: Write failing public rendering and navigation tests**

Create a happy-dom `src/PublicScheduleView.test.tsx` with fixed `now = new Date('2026-08-19T12:00:00')` and a `loadWeek` mock. Cover these assertions:

```ts
expect(container.textContent).toContain('Катя 1');
expect(container.textContent).toContain('Физика');
expect(container.textContent).toContain('16:00–17:30');
expect(container.textContent).not.toContain('325');
expect(container.textContent).not.toContain('секретная заметка');
expect(container.querySelector('.theme-toggle')).toBeNull();
expect(container.querySelector('.price-toggle-button')).toBeNull();
expect(container.querySelector('[draggable="true"]')).toBeNull();
expect(container.querySelector('.public-lesson-card')?.tagName).toBe('ARTICLE');
expect(document.documentElement.dataset.theme).toBe('light');
```

Assert the previous-week button is disabled on `2026-08-17`, next loads `2026-08-24`, and today returns to `2026-08-17`. Assert `token={null}` immediately renders `Ссылка больше не действует` without calling `loadWeek`. Cover a first-load `PublicScheduleLoadError` and its `Повторить` action.

- [ ] **Step 2: Run the public view tests and confirm RED**

Run: `npm.cmd test -- src/PublicScheduleView.test.tsx`

Expected: FAIL because the temporary shell has no grid, data flow, or navigation.

- [ ] **Step 3: Implement date and display helpers locally**

Inside `PublicScheduleView.tsx`, define `DISPLAY_HOURS` from 9 through 20, Russian subject labels, `toLocalIsoDate`, `addPublicDays`, `startOfWeek`, `getWeekDays`, `getHourSlotTime`, minute offset, and end-time formatting for 60/90-minute lessons. Keep these pure helpers in the public module; do not import `scheduleStorage`, because that module also owns authenticated full-row storage and sample lessons containing prices and notes.

Expose these component props:

```ts
type PublicScheduleViewProps = {
  token: string | null;
  now?: () => Date;
  loadWeek?: typeof loadPublicScheduleWeek;
};
```

Default `now` to `() => new Date()` and `loadWeek` to `loadPublicScheduleWeek`.

- [ ] **Step 4: Implement initial loading, unavailable, and retry states**

Use state for `weekStart`, `lessons`, `isInitialLoading`, `isUnavailable`, and `statusMessage`. On null token, render:

```tsx
<main className="public-schedule-page public-schedule-state" data-theme="light">
  <section role="alert">
    <h1>Ссылка больше не действует</h1>
    <p>Попросите Ладу прислать новую ссылку на расписание.</p>
  </section>
</main>
```

For a first-load network failure render `Не удалось загрузить расписание` and a `Повторить` button. A valid empty result renders the grid with `На этой неделе занятий нет`, not the unavailable state.

- [ ] **Step 5: Implement the non-interactive weekly grid**

Render a `.public-schedule-page` containing a header, week controls, week label, day headings, and hourly rows. Use `<div className="public-slot">` for cells and `<article className="public-lesson-card subject-${lesson.subject}">` for lessons. Do not use button slots, drag handlers, lesson IDs, click handlers, or portals.

Each card must render exactly:

```tsx
<span>
  {SUBJECT_LABELS[lesson.subject]} ·{' '}
  <span className="lesson-time">{lesson.time}–{getPublicLessonEndTime(lesson)}</span>
</span>
<strong>{lesson.studentLabel}</strong>
```

Group rows by `${lesson.date}-${getHourSlotTime(lesson.time)}`. Position cards with existing `--lesson-offset` and `--lesson-height` variables derived only from time and duration.

- [ ] **Step 6: Implement current/future navigation**

Capture `currentWeekStart = startOfWeek(toLocalIsoDate(now()))`. Disable previous when `weekStart <= currentWeekStart`; the handler must also clamp to `currentWeekStart`. The next handler adds seven days. `Сегодня` sets the current week. Every week change starts a load for that selected week.

- [ ] **Step 7: Add public-only CSS**

Append styles scoped under `.public-schedule-page` so authenticated selectors are unchanged. Reuse light palette variables and calendar dimensions, but define:

- a centered maximum-width schedule panel;
- non-button `.public-slot` cells with the same minimum row height;
- `.public-lesson-card` positioning and subject colors;
- disabled previous-navigation appearance;
- `.public-schedule-state` and retry button;
- a responsive rule below `760px` that prevents header/control overlap and preserves horizontal calendar scrolling.

The public root must explicitly set `color-scheme: light` and the light variable values needed to override a previously saved dark document state.

- [ ] **Step 8: Run public rendering and stylesheet regression tests**

Run: `npm.cmd test -- src/PublicScheduleView.test.tsx src/themeStyles.test.ts src/textEncoding.test.ts`

Expected: PASS with approved content only and valid Russian UTF-8.

- [ ] **Step 9: Commit the public view**

```powershell
git add -- src/PublicScheduleView.tsx src/PublicScheduleView.test.tsx src/styles.css
git commit -m "Build read-only public schedule view"
```

### Task 4: Add polling and stale-response protection

**Files:**
- Modify: `src/PublicScheduleView.tsx`
- Create: `src/PublicScheduleView.refresh.test.tsx`

**Interfaces:**
- Consumes: `loadWeek(token, weekStart)` from Task 2.
- Produces: `PUBLIC_SCHEDULE_REFRESH_MS = 15_000` and generation-guarded refresh behavior.

- [ ] **Step 1: Write failing polling and lifecycle tests**

In `src/PublicScheduleView.refresh.test.tsx`, use happy-dom, `vi.useFakeTimers()`, fixed `now`, and a mocked `loadWeek`. Cover:

- initial call occurs once for the current week;
- advancing `14_999` ms makes no call and one more millisecond triggers a refresh;
- interval refresh does not blank an already rendered lesson;
- `window.focus` triggers immediate refresh;
- `visibilitychange` triggers refresh only when `document.visibilityState === 'visible'`;
- unmount clears the interval and listeners;
- a rejected refresh preserves rows and shows `Не удалось обновить`;
- a later success clears that status;
- a deferred response from the old week cannot replace a newer week's rows.

Use a local deferred helper:

```ts
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}
```

- [ ] **Step 2: Run refresh tests and confirm RED**

Run: `npm.cmd test -- src/PublicScheduleView.refresh.test.tsx`

Expected: FAIL because interval, focus/visibility, and generation behavior are absent.

- [ ] **Step 3: Implement one generation-guarded refresh function**

Export:

```ts
export const PUBLIC_SCHEDULE_REFRESH_MS = 15_000;
```

Keep `requestGenerationRef`. Every refresh increments it and captures the token and week. Apply success or failure only when its generation is still current and the component is mounted. Set `isInitialLoading` only while no successful data has been rendered. Map `PublicScheduleUnavailableError` to the terminal unavailable screen and other refresh errors to the non-blocking status when rows already exist.

- [ ] **Step 4: Add visible-tab polling and lifecycle refresh**

Create the interval only for a non-null token. Its callback returns without loading when `document.visibilityState === 'hidden'`. Add `focus` and `visibilitychange` listeners; the latter refreshes only after visibility becomes `visible`. Clean up the interval and both listeners on dependency change/unmount. A selected-week change invalidates the old generation before starting its load.

- [ ] **Step 5: Run refresh and public view tests**

Run: `npm.cmd test -- src/PublicScheduleView.refresh.test.tsx src/PublicScheduleView.test.tsx src/publicScheduleStorage.test.ts`

Expected: PASS with no React act warnings or unhandled promises.

- [ ] **Step 6: Commit refresh behavior**

```powershell
git add -- src/PublicScheduleView.tsx src/PublicScheduleView.refresh.test.tsx
git commit -m "Refresh public schedule automatically"
```

### Task 5: Add editor link management

**Files:**
- Create: `src/scheduleShareStorage.ts`
- Create: `src/scheduleShareStorage.test.ts`
- Create: `src/ShareScheduleDialog.tsx`
- Create: `src/ShareScheduleDialog.test.tsx`
- Modify: `src/App.tsx`
- Create: `src/App.shareSchedule.test.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Produces: `getOrCreatePublicScheduleToken(): Promise<string>`.
- Produces: `rotatePublicScheduleToken(): Promise<string>`.
- Produces: `buildPublicScheduleUrl(token: string, location?: Pick<Location, 'origin' | 'pathname'>): string`.
- Produces: `ShareScheduleDialog({ onClose })`, rendered only for editor access.

- [ ] **Step 1: Write failing share-storage tests**

Create `src/scheduleShareStorage.test.ts` with a Supabase RPC mock. Assert the get/create and rotate functions call `get_or_create_public_schedule_share` and `rotate_public_schedule_share` with no argument object, return the UUID string, and translate null/error responses to `Не удалось получить ссылку` or `Не удалось обновить ссылку` without leaking backend messages.

Assert:

```ts
expect(buildPublicScheduleUrl(token, {
  origin: 'https://schedule.example',
  pathname: '/app/',
})).toBe(`https://schedule.example/app/#/schedule/${token}`);
```

- [ ] **Step 2: Implement the share-storage module**

Create `src/scheduleShareStorage.ts`. Require `supabase`, call the two exact RPC names, validate returned values with the same UUID pattern as the route parser, and throw only the two safe Russian messages. Build the URL from `origin`, normalized `pathname`, and the hash route; never log the token.

- [ ] **Step 3: Write failing dialog tests**

Create happy-dom `src/ShareScheduleDialog.test.tsx`. Mock the storage module and `navigator.clipboard.writeText`. Cover:

- opening loads and displays the active link;
- `Копировать ссылку` copies that exact link and reports `Ссылка скопирована`;
- clipboard rejection keeps a selectable readonly input and reports `Скопируйте ссылку вручную`;
- declining `window.confirm` does not rotate;
- confirming calls rotation once, replaces the displayed link, and copies the new link;
- storage failures show only their safe message;
- close button calls `onClose`.

- [ ] **Step 4: Implement the dialog**

Create `src/ShareScheduleDialog.tsx` using the existing modal backdrop conventions. Load the active token once on mount, turn it into a URL, and render a readonly input plus copy/rotate/close buttons. Use this confirmation text:

```text
Старая ссылка сразу перестанет работать. Обновить ссылку?
```

Disable copy/rotate while loading or rotating. After rotation, update the input before attempting clipboard copy. Clipboard failure is non-fatal.

- [ ] **Step 5: Write failing App access tests**

Create `src/App.shareSchedule.test.tsx` using the auth/access mock pattern from `App.theme.test.tsx`. For an authenticated editor, assert a button titled `Поделиться расписанием` exists and opens the dialog. For `readonly`, assert the button is absent. Also assert opening the dialog does not call lesson/student mutation functions.

- [ ] **Step 6: Integrate the editor-only action**

In `src/App.tsx`:

- import `Share2` from `lucide-react` and `ShareScheduleDialog`;
- add `isShareScheduleOpen` state;
- render the share icon button in `.week-controls` only when `isEditor`;
- open it with `setIsShareScheduleOpen(true)`;
- render `ShareScheduleDialog` after the main layout when open and editor access is still active;
- close the dialog automatically in the existing effect that reacts to losing editor access or session.

Do not change price, theme, student, logout, or week-navigation handlers.

- [ ] **Step 7: Add dialog styles and run focused tests**

Reuse existing modal tokens and add scoped `.share-schedule-*` rules for the link field, actions, and status copy. Run:

`npm.cmd test -- src/scheduleShareStorage.test.ts src/ShareScheduleDialog.test.tsx src/App.shareSchedule.test.tsx src/App.theme.test.tsx src/accessControl.test.ts`

Expected: PASS; editor can manage the link and read-only users cannot see the entry point.

- [ ] **Step 8: Commit link management**

```powershell
git add -- src/scheduleShareStorage.ts src/scheduleShareStorage.test.ts src/ShareScheduleDialog.tsx src/ShareScheduleDialog.test.tsx src/App.tsx src/App.shareSchedule.test.tsx src/styles.css
git commit -m "Add public schedule link management"
```

### Task 6: Document deployment and verify the complete feature

**Files:**
- Modify: `README.md`
- Verify: all files from Tasks 1–5

**Interfaces:**
- Consumes: the completed SQL, public viewer, polling, and share management.
- Produces: a reviewed branch and an exact schema-first deployment checklist.

- [ ] **Step 1: Add deployment documentation**

Add a `Публичная ссылка на расписание` section to `README.md` that states:

1. run the complete updated `supabase/schema.sql` in Supabase SQL Editor before deploying the frontend;
2. deploy the frontend only after all three RPC functions exist;
3. log in as an editor, open `Поделиться расписанием`, and copy the link;
4. test the link in a private browser window;
5. rotate it once and confirm the old link shows `Ссылка больше не действует`;
6. never paste the token into logs, issues, or screenshots intended for public sharing.

Include these read-only verification queries:

```sql
select proname, proacl
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in (
    'get_public_schedule_week',
    'get_or_create_public_schedule_share',
    'rotate_public_schedule_share'
  )
order by proname;

select count(*) as active_links
from public.schedule_shares
where revoked_at is null;
```

Expected after an editor first opens the dialog: all three functions are listed and `active_links = 1`.

- [ ] **Step 2: Run the complete automated suite**

Run: `npm.cmd test`

Expected: all test files pass with zero failures and no unhandled promise or React act warnings.

- [ ] **Step 3: Build the production bundle**

Run: `npm.cmd run build`

Expected: TypeScript and Vite finish successfully.

- [ ] **Step 4: Check patch hygiene and scope**

Run:

```powershell
git diff --check
git status --short
git diff --stat main...HEAD
```

Expected: no whitespace errors; changes are limited to the approved spec/plan, Supabase schema, public route/storage/view, share management, tests, styles, and README.

- [ ] **Step 5: Perform database-backed acceptance checks**

After applying `supabase/schema.sql` to the target project and deploying/serving the frontend:

1. As Lada/editor, create the link and open it in a private session without login.
2. Inspect the `get_public_schedule_week` response and confirm its keys are only `student_label`, `subject`, `lesson_date`, `lesson_time`, and `duration_minutes`.
3. Confirm the page has no prices, notes, tariff/student manager, theme toggle, logout, plus icons, clickable lesson cards, or drag behavior.
4. Confirm the light theme on desktop and below `760px`.
5. Confirm previous navigation is disabled on the current week and future navigation works.
6. Edit a lesson in the authenticated app and confirm the already-open public page changes within 15 seconds.
7. Leave the public tab hidden, edit again, return to it, and confirm it refreshes immediately.
8. Rotate the link, confirm the old link becomes unavailable, and confirm the new link works.
9. Confirm an authenticated read-only user cannot see `Поделиться расписанием`.

- [ ] **Step 6: Commit documentation**

```powershell
git add -- README.md
git commit -m "Document public schedule deployment"
```

- [ ] **Step 7: Request final review and finish the branch**

Use `superpowers:requesting-code-review`, then `superpowers:verification-before-completion`, and finally `superpowers:finishing-a-development-branch`. Do not apply the production schema, push, merge, or publish without the user's explicit authorization.
