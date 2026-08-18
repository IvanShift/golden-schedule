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
    expect(parsePublicScheduleRoute('#/schedule')).toEqual({ mode: 'public', token: null });
    expect(parsePublicScheduleRoute('#/schedule/')).toEqual({ mode: 'public', token: null });
    expect(parsePublicScheduleRoute('#/schedule/not-a-token')).toEqual({ mode: 'public', token: null });
    expect(parsePublicScheduleRoute(`#/schedule/${token}/extra`)).toEqual({ mode: 'public', token: null });
  });
});
