/** The route table (ADR-009). main.tsx makes a hash router of it; tests make a memory router. */
import type { RouteObject } from 'react-router';
import { AppShell } from './AppShell';
import { BrowseScreen } from './BrowseScreen';
import { HomeScreen } from './HomeScreen';
import { ImportScreen } from './ImportScreen';
import { ItemDetailScreen } from './ItemDetailScreen';
import { NotFoundScreen } from './NotFoundScreen';
import { NextReading } from './reading/NextReading';
import { ReadingScreen } from './reading/ReadingScreen';
import { RedoList } from './reading/RedoList';
import { ScoresScreen } from './scores/ScoresScreen';
import { SettingsScreen } from './SettingsScreen';
import { LearnScreen } from './study/LearnScreen';
import { PracticeScreen } from './study/PracticeScreen';

export const appRoutes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'import', element: <ImportScreen /> },
      { path: 'settings', element: <SettingsScreen /> },
      { path: 'learn/:category', element: <LearnScreen /> },
      { path: 'revise/:category', element: <PracticeScreen mode="revise" /> },
      { path: 'quiz/:category', element: <PracticeScreen mode="quiz" /> },
      { path: 'browse/:category', element: <BrowseScreen /> },
      { path: 'browse/:category/:itemId', element: <ItemDetailScreen /> },
      { path: 'reading/next', element: <NextReading /> },
      { path: 'reading/redo', element: <RedoList /> },
      { path: 'reading/:id', element: <ReadingScreen /> },
      { path: 'scores/:category', element: <ScoresScreen /> },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];
