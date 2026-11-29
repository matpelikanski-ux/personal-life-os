import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import './index.css';
import { startPwa } from './lib/pwa';
import { applyTheme, watchSystemTheme } from './lib/theme';
import { startSyncService } from './sync/service';
import { Layout } from './ui/Layout';
import { TasksPage } from './pages/TasksPage';
import { TodayPage } from './pages/TodayPage';
import { HabitsPage } from './pages/HabitsPage';
import { WeekPage } from './pages/WeekPage';
import { SettingsPage } from './pages/SettingsPage';

applyTheme();
watchSystemTheme();
startSyncService();
startPwa();
// Prośba o trwałe przechowywanie, by przeglądarka nie usuwała danych lokalnych przy braku miejsca
void navigator.storage?.persist?.();

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/dzis" replace /> },
      { path: 'dzis', element: <TodayPage /> },
      { path: 'zadania', element: <TasksPage /> },
      { path: 'nawyki', element: <HabitsPage /> },
      { path: 'tydzien', element: <WeekPage /> },
      { path: 'ustawienia', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/dzis" replace /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
