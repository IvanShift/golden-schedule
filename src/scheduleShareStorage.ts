import { supabase } from './supabaseClient';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const GET_SHARE_ERROR = 'Не удалось получить ссылку';
const ROTATE_SHARE_ERROR = 'Не удалось обновить ссылку';

async function loadShareToken(
  rpcName: 'get_or_create_public_schedule_share' | 'rotate_public_schedule_share',
  safeMessage: string,
) {
  if (!supabase) {
    throw new Error(safeMessage);
  }

  try {
    const { data, error } = await supabase.rpc(rpcName);

    if (error || typeof data !== 'string' || !UUID_PATTERN.test(data)) {
      throw new Error(safeMessage);
    }

    return data;
  } catch {
    throw new Error(safeMessage);
  }
}

export function getOrCreatePublicScheduleToken() {
  return loadShareToken('get_or_create_public_schedule_share', GET_SHARE_ERROR);
}

export function rotatePublicScheduleToken() {
  return loadShareToken('rotate_public_schedule_share', ROTATE_SHARE_ERROR);
}

export function buildPublicScheduleUrl(
  token: string,
  location: Pick<Location, 'origin' | 'pathname'> = window.location,
) {
  const pathnameParts = location.pathname.split('/').filter(Boolean);
  // A visitor may be on .../index.html; the link must point at the directory.
  if (pathnameParts.length && /.html?$/i.test(pathnameParts[pathnameParts.length - 1])) {
    pathnameParts.pop();
  }
  const pathname = pathnameParts.length ? `/${pathnameParts.join('/')}/` : '/';
  return `${location.origin.replace(/\/$/, '')}${pathname}#/schedule/${token}`;
}
