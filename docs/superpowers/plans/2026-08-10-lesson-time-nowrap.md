# Lesson Time No-Wrap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep every lesson time range, such as `10:30–11:30`, on one line inside its lesson card.

**Architecture:** Preserve the existing lesson-card structure and isolate the time range in a nested semantic styling hook. Apply a single theme-independent CSS rule so the subject can still wrap while the time range cannot.

**Tech Stack:** React 18, TypeScript, CSS, Vitest, happy-dom

## Global Constraints

- The time range must always remain intact on one line.
- The subject label may wrap independently when space is limited.
- Lesson-card, schedule, and character dimensions must not change.
- Light and dark themes must use the same behavior.
- Do not change time formatting, prices, or lesson data.

---

### Task 1: Make the lesson time range non-breaking

**Files:**
- Modify: `src/App.lessonDisplay.test.tsx`
- Modify: `src/App.tsx:950-953`
- Modify: `src/styles.css:789-793`

**Interfaces:**
- Consumes: Existing `lesson.time: string` and `getLessonEndTime(lesson): string` rendering path.
- Produces: A `.lesson-time` element containing the complete rendered interval and a theme-independent `white-space: nowrap` rule.

- [ ] **Step 1: Write the failing regression test**

Add this test to the existing `lesson duration and price display` suite in `src/App.lessonDisplay.test.tsx`:

```tsx
it('keeps the complete lesson time range on one line', async () => {
  await act(async () => {
    root.render(<App />);
  });

  const timeRange = container.querySelector<HTMLElement>(
    '[data-lesson-id="long"] .lesson-time',
  );

  expect(timeRange?.textContent).toBe('12:30–14:00');
  expect(document.defaultView.getComputedStyle(timeRange as HTMLElement).whiteSpace).toBe('nowrap');
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npm test -- src/App.lessonDisplay.test.tsx
```

Expected: FAIL because `.lesson-time` does not exist yet, so `timeRange?.textContent` is `undefined`.

- [ ] **Step 3: Add the minimal markup hook**

Replace the current lesson label in `src/App.tsx` with:

```tsx
<span>
  {SUBJECT_LABELS[lesson.subject]} ·{' '}
  <span className="lesson-time">
    {lesson.time}–{getLessonEndTime(lesson)}
  </span>
</span>
```

- [ ] **Step 4: Add the minimal non-breaking style**

Add this rule near the existing `.lesson-card span` styles in `src/styles.css`:

```css
.lesson-card .lesson-time {
  white-space: nowrap;
}
```

- [ ] **Step 5: Run the focused test and verify GREEN**

Run:

```powershell
npm test -- src/App.lessonDisplay.test.tsx
```

Expected: PASS with all tests in `App.lessonDisplay.test.tsx` passing.

- [ ] **Step 6: Run full verification**

Run:

```powershell
npm test
npm run build
git diff --check
```

Expected: all Vitest tests pass, the production build exits with code `0`, and `git diff --check` reports no whitespace errors.

- [ ] **Step 7: Commit the implementation**

```powershell
git add -- src/App.lessonDisplay.test.tsx src/App.tsx src/styles.css docs/superpowers/plans/2026-08-10-lesson-time-nowrap.md
git commit -m "Keep lesson time ranges on one line"
```
