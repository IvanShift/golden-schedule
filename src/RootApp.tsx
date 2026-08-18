import { App } from './App';
import { PublicScheduleView } from './PublicScheduleView';
import type { PublicScheduleRoute } from './publicScheduleRoute';
import type { Theme } from './theme';

export function RootApp({ route, initialTheme }: { route: PublicScheduleRoute; initialTheme: Theme }) {
  return route.mode === 'public'
    ? <PublicScheduleView token={route.token} />
    : <App initialTheme={initialTheme} />;
}
