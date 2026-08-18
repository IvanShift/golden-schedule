# Public Schedule Share Design

## Goal

Let Lada give students one revocable link that opens the shared weekly schedule without login. The public page is view-only, always uses the light theme, updates automatically, and never exposes prices or lesson notes.

## Product Scope

The first release provides one common schedule link for all students.

The public page shows:

- the student label exactly as Lada stored it, including labels such as `Катя 1`;
- subject;
- lesson date and start time;
- lesson duration.

The public page does not show or load:

- lesson prices or weekly revenue totals;
- lesson notes;
- the student directory or student tariffs;
- edit, add, delete, drag, or administrative controls;
- authentication, logout, or theme controls.

The page opens on the current week. Students may navigate to future weeks and return to the current week, but cannot navigate to a week before the current one. Days earlier in the current week remain visible as part of that week's grid.

The public schedule always uses the light theme, regardless of the visitor's saved theme or operating-system preference.

## Recommended Architecture

Keep the authenticated editor and the public viewer as separate application paths. The root entry point inspects the URL before mounting the existing authenticated `App`:

- a valid public hash route mounts `PublicScheduleView`;
- every other URL mounts the existing authenticated application unchanged.

Use a hash route such as:

```text
https://example.com/#/schedule/<secret-token>
```

The hash works on static hosting without rewrite rules and is not included in normal HTTP requests or referrer headers. The frontend sends the token only in the explicit Supabase RPC request.

Do not reuse the existing authenticated read-only role for this feature. That role requires an account and its current storage path loads student tariffs and full lesson rows. The public viewer must use a separate, intentionally narrow data contract.

## Database and Access Control

### Share records

Add `public.schedule_shares` with:

- `token uuid primary key default gen_random_uuid()`;
- `created_at timestamptz not null default now()`;
- `created_by uuid not null references auth.users(id)`;
- `revoked_at timestamptz null`.

Only one active share is needed for the first release. Rotation revokes every active record before inserting a new one.

Enforce that invariant with a partial unique index on a constant expression where `revoked_at is null`. The get-or-create and rotation functions perform their work transactionally so concurrent editor requests cannot leave two active shares.

Enable RLS on the table and grant neither `anon` nor ordinary authenticated clients direct table access. Share management and public reads happen only through dedicated functions. Revoke each function's default `public` execute privilege, then grant the editor functions to `authenticated` and the public read function to both `anon` and `authenticated` so the same link also works in a browser that already has a Lada session.

### Editor functions

Provide authenticated `security definer` functions with a fixed `search_path`:

- `get_or_create_public_schedule_share()` returns the current active token, creating one when none exists;
- `rotate_public_schedule_share()` revokes the active token and returns a newly generated token.

Both functions must verify `public.current_user_access_level() = 'editor'`. A read-only account cannot obtain or rotate the public link.

Rotation is atomic so there is never more than one active token and the old token stops working immediately.

### Public read function

Provide an anon-callable `security definer` function:

```text
get_public_schedule_week(p_token uuid, p_week_start date)
```

The function:

1. validates that `p_token` belongs to an active share, otherwise raises one stable `public_schedule_unavailable` error for both unknown and revoked tokens;
2. requires `p_week_start` to be a Monday;
3. rejects weeks before the database's current calendar week;
4. selects lessons only from `p_week_start` through `p_week_start + 6 days`;
5. returns only `student_label`, `subject`, `lesson_date`, `lesson_time`, and `duration_minutes`;
6. orders rows by date and time.

It must not return a lesson identifier, `base_price_kopecks`, `note`, student tariff, or any student-table row. Invalid and revoked tokens produce the same stable error so callers cannot distinguish their history. A valid week with no lessons returns an empty result and is not treated as an invalid link.

Direct anonymous access to `lessons`, `students`, `user_roles`, and `schedule_shares` remains revoked. The public RPC is the only anonymous data path.

## Frontend Components

### Route selection

Add a small route parser that recognizes only `#/schedule/<uuid>`. An absent or malformed token falls back to the authenticated app unless the URL is clearly a public schedule route; a malformed public route renders the unavailable-link state without contacting Supabase.

Public mode must not initialize Supabase Auth listeners, load the current access level, load students, or call the existing full-row `loadLessons()` function.

### Public data boundary

Add a `PublicLesson` type containing only:

- `studentLabel`;
- `subject`;
- `date`;
- `time`;
- `durationMinutes`.

Add `publicScheduleStorage` with one operation:

```text
loadPublicScheduleWeek(token, weekStart): Promise<PublicLesson[]>
```

This module calls only `get_public_schedule_week` and maps its narrow result. It never maps or stores price and note fields.

### Public schedule view

`PublicScheduleView` reuses the visual language of the existing weekly grid but remains behaviorally independent. It provides:

- a simple public header and current week label;
- previous, today, and next navigation, with previous disabled on the current week;
- the existing time grid and non-interactive lesson cards;
- a fixed light-theme root;
- responsive behavior matching the existing schedule where practical.

Cards show the stored student label, subject, start time, and duration. They are not buttons, are not draggable, and do not open dialogs.

No price toggle, theme toggle, student manager, logout control, weekly price total, plus icon, or editing modal is rendered in this component.

### Link management

Add an editor-only `Поделиться расписанием` action to the authenticated header. Its dialog provides:

- the current public link in a selectable field;
- `Копировать ссылку`;
- `Обновить ссылку`.

Rotation requires confirmation because it immediately invalidates the old link. After successful rotation the dialog replaces the displayed link and attempts to copy the new one. If clipboard access fails, the link remains selected and can be copied manually.

Read-only authenticated users do not see this action.

## Refresh and Concurrency Behavior

The public view loads immediately when opened and refreshes the selected week every 15 seconds while the document is visible. It also refreshes immediately when:

- the browser tab becomes visible again;
- the window regains focus;
- the visitor changes the selected week.

Each request is associated with the token, selected week, and a monotonically increasing request generation. A late response for a previous week or superseded request must not replace current data.

The first load shows a loading state. Subsequent refreshes keep the current schedule visible rather than blanking the grid.

This is intentionally polling rather than Supabase Realtime. It provides sufficiently fresh schedule data without granting anonymous subscription access to a table or adding a separate broadcast service.

## Errors and Privacy

- Invalid, malformed, or revoked tokens show `Ссылка больше не действует` and no schedule data.
- A first-load network failure shows `Не удалось загрузить расписание` with a retry action.
- A refresh failure keeps previously loaded rows visible and shows a non-blocking `Не удалось обновить` status.
- Successful refresh clears the transient status.
- Public schedule data is not written to local storage or another persistent browser cache.
- Error messages do not include tokens, raw Supabase errors, SQL details, prices, or notes.
- Application logs must not print the share token.

## Testing Strategy

### Database contract

Protect the SQL contract with tests or schema assertions that verify:

- anonymous direct table reads remain revoked;
- editor-only share functions enforce the editor role;
- rotation revokes the old token and creates exactly one active token;
- the public function rejects invalid, revoked, non-Monday, and historical requests;
- the public function returns current/future week rows only;
- its declared return columns exclude price, note, student tariff, and internal lesson ID.

### Storage tests

Verify RPC arguments, row mapping, result ordering, and safe normalization of public rows. Errors must be translated into the public error categories without leaking backend details.

### UI integration tests

Verify that public mode:

- bypasses auth and never loads students or full lesson rows;
- always uses the light theme;
- renders only the approved lesson fields;
- contains no prices, notes, editing affordances, theme control, or logout control;
- disables past-week navigation while allowing future weeks;
- refreshes every 15 seconds and on focus/visibility changes;
- ignores stale responses after week changes;
- preserves visible data during refresh failures;
- renders invalid/revoked-link and first-load failure states.

Verify that the authenticated editor can copy and rotate the link, a read-only user cannot see the share action, and the existing editor/read-only behavior remains unchanged.

Run the complete test suite and production build after focused tests pass.

## Deployment

This feature requires both the updated Supabase schema and the frontend deployment. Apply the idempotent schema changes before publishing the frontend so public routes cannot reach missing RPC functions.

After deployment:

1. create or retrieve the active link as an editor;
2. confirm it opens without authentication in a private browser session;
3. confirm prices and notes are absent from both the DOM and the RPC response;
4. edit a lesson as Lada and confirm the public page updates within 15 seconds;
5. rotate the link and confirm the old link stops working while the new link succeeds;
6. confirm current and future week navigation and the fixed light theme on desktop and mobile widths.

## Deferred Work

The first release deliberately excludes:

- personal per-student links or filtering;
- passwords, expiry dates, or view analytics;
- sub-second realtime delivery;
- dark-theme public viewing;
- historical-week access;
- lesson notes and any price information.

These can be added later without widening the first release's public data contract.
