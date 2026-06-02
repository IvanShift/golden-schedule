import { supabase } from './supabaseClient';

export type AccessLevel = 'editor' | 'readonly';

export function normalizeAccessLevel(accessLevel: unknown): AccessLevel {
  return accessLevel === 'readonly' ? 'readonly' : 'editor';
}

export function canEdit(accessLevel: AccessLevel) {
  return accessLevel === 'editor';
}

export async function loadCurrentAccessLevel(): Promise<AccessLevel> {
  if (!supabase) {
    return 'editor';
  }

  const { data, error } = await supabase.rpc('current_user_access_level');

  if (error) {
    throw error;
  }

  return normalizeAccessLevel(data);
}
