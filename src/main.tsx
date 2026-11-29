import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import './index.css';
import { startPwa } from './lib/pwa';
import { applyTheme, watchSystemTheme } from './lib/theme';
import { startSyncService } from './sync/service';
import { Layout } from './ui/Layout';
import { TasksPage } from './pages/TasksPage';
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
      { index: true, element: <Navigate to="/zadania" replace /> },
      { path: 'zadania', element: <TasksPage /> },
      { path: 'ustawienia', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/zadania" replace /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
