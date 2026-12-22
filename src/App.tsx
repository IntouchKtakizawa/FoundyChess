import { lazy, Suspense, type ComponentType } from 'react'
import { createBrowserRouter, Link, RouterProvider, type RouteObject } from 'react-router'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AppShell } from './components/layout/AppShell'
import { Loading, PageHeader } from './components/ui'
import { AccountProvider, useAccount } from './contexts/AccountContext'
import { ReviewQueueProvider } from './contexts/ReviewQueueContext'
import { SettingsProvider } from './contexts/SettingsContext'
import { ToastProvider } from './contexts/ToastContext'
import type { RoutePath } from './routes'

const page = (load: () => Promise<{ default: ComponentType }>) => {
  const Page = lazy(load)
  return (
    <Suspense fallback={<Loading />}>
      <Page />
    </Suspense>
  )
}

const PAGES: Record<RoutePath, React.ReactNode> = {
  '/': page(() => import('./pages/OverviewPage')),
  '/play': page(() => import('./pages/PlayPage')),
  '/analysis': page(() => import('./pages/AnalysisPage')),
  '/puzzles': page(() => import('./pages/PuzzlesPage')),
  '/openings': page(() => import('./pages/OpeningsPage')),
  '/training': page(() => import('./pages/TrainingPage')),
  '/statistics': page(() => import('./pages/StatisticsPage')),
  '/profile': page(() => import('./pages/ProfilePage')),
  '/settings': page(() => import('./pages/SettingsPage')),
  '/import': page(() => import('./pages/ImportPage')),
  '/library': page(() => import('./pages/LibraryPage')),
}

function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" intro="This address does not belong to a FoundyChess page." />
      <Link to="/" className="font-semibold text-accent-text underline underline-offset-4">
        Go to the overview
      </Link>
    </>
  )
}

const children: RouteObject[] = [
  ...Object.entries(PAGES).map(([path, element]) => (path === '/' ? { index: true, element } : { path: path.slice(1), element })),
  { path: '*', element: <NotFound /> },
]

const router = createBrowserRouter([{ path: '/', element: <AppShell />, children }], {
  basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
})

/** Waits for a returning user's account so that guest data never flashes first. */
function Ready() {
  const { ready } = useAccount()
  return ready ? <RouterProvider router={router} /> : <div className="p-8"><Loading label="Restoring your account" /></div>
}

export function App() {
  return (
    <ErrorBoundary>
      <AccountProvider>
        <SettingsProvider>
          <ToastProvider>
            <ReviewQueueProvider>
              <Ready />
            </ReviewQueueProvider>
          </ToastProvider>
        </SettingsProvider>
      </AccountProvider>
    </ErrorBoundary>
  )
}
