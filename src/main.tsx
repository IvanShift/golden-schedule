import React from 'react';
import ReactDOM from 'react-dom/client';
import { RootApp } from './RootApp';
import './styles.css';
import { applyTheme, readStoredTheme } from './theme';
import { parsePublicScheduleRoute } from './publicScheduleRoute';

const route = parsePublicScheduleRoute(window.location.hash);
const initialTheme = route.mode === 'public' ? 'light' : readStoredTheme();
applyTheme(initialTheme);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootApp route={route} initialTheme={initialTheme} />
  </React.StrictMode>,
);
