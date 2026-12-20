/** The route table (ADR-009). main.tsx makes a hash router of it; tests make a memory router. */
import type { RouteObject } from 'react-router';
import { AppShell } from './AppShell';
import { BrowseScreen } from './BrowseScreen';
import { HomeScreen } from './HomeScreen';
import { ImportScreen } from './ImportScreen';
import { ItemDetailScreen } from './ItemDetailScreen';
import { NotFoundScreen } from './NotFoundScreen';
import { SettingsScreen } from './SettingsScreen';

export const appRoutes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'import', element: <ImportScreen /> },
      { path: 'settings', element: <SettingsScreen /> },
      { path: 'browse/:category', element: <BrowseScreen /> },
      { path: 'browse/:category/:itemId', element: <ItemDetailScreen /> },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];
