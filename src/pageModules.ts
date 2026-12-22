import type { ComponentType } from 'react'
import type { LoadingShape } from './components/ui'
import type { RoutePath } from './routes'

type PageModule = Promise<{ default: ComponentType }>

/** How each page is loaded, and the outline shown until it is there. */
export const PAGES: Record<RoutePath, { load: () => PageModule; shape: LoadingShape }> = {
  '/': { load: () => import('./pages/OverviewPage'), shape: 'page' },
  '/play': { load: () => import('./pages/PlayPage'), shape: 'board' },
  '/analysis': { load: () => import('./pages/AnalysisPage'), shape: 'board' },
  '/puzzles': { load: () => import('./pages/PuzzlesPage'), shape: 'board' },
  '/openings': { load: () => import('./pages/OpeningsPage'), shape: 'board' },
  '/training': { load: () => import('./pages/TrainingPage'), shape: 'page' },
  '/statistics': { load: () => import('./pages/StatisticsPage'), shape: 'page' },
  '/profile': { load: () => import('./pages/ProfilePage'), shape: 'page' },
  '/settings': { load: () => import('./pages/SettingsPage'), shape: 'page' },
  '/import': { load: () => import('./pages/ImportPage'), shape: 'page' },
  '/library': { load: () => import('./pages/LibraryPage'), shape: 'table' },
}

/** Fetches a page's script early, when a pointer or the keyboard reaches its link. A failure shows when the page is opened. */
export function preloadPage(to: string): void {
  const path = to.split('?')[0] as RoutePath
  void PAGES[path]?.load().catch(() => {})
}
