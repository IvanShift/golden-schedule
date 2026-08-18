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
