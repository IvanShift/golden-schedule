const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const PUBLIC_NAMESPACE = '#/schedule';
const PUBLIC_ROUTE = new RegExp(`^#/schedule/(${UUID_PATTERN})$`, 'i');

export type PublicScheduleRoute =
  | { mode: 'authenticated' }
  | { mode: 'public'; token: string | null };

export function parsePublicScheduleRoute(hash: string): PublicScheduleRoute {
  if (hash !== PUBLIC_NAMESPACE && !hash.startsWith(`${PUBLIC_NAMESPACE}/`)) {
    return { mode: 'authenticated' };
  }

  const match = hash.match(PUBLIC_ROUTE);
  return { mode: 'public', token: match?.[1].toLowerCase() ?? null };
}
