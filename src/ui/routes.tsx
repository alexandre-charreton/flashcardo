/** The route table (ADR-009). main.tsx makes a hash router of it; tests make a memory router. */
import type { RouteObject } from 'react-router';
import { AppShell } from './AppShell';
import { HomeScreen } from './HomeScreen';
import { ImportScreen } from './ImportScreen';
import { NotFoundScreen } from './NotFoundScreen';

export const appRoutes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'import', element: <ImportScreen /> },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];
