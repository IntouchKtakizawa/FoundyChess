import { lazy, Suspense } from 'react'
import { createBrowserRouter, Link, RouterProvider, type RouteObject } from 'react-router'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AppShell } from './components/layout/AppShell'
import { Loading, PageHeader } from './components/ui'
import { AccountProvider, useAccount } from './contexts/AccountContext'
import { ReviewQueueProvider } from './contexts/ReviewQueueContext'
import { SettingsProvider } from './contexts/SettingsContext'
import { ToastProvider } from './contexts/ToastContext'
import { PAGES } from './pageModules'
import { ROUTE_PATHS, type RoutePath } from './routes'

const element = (path: RoutePath) => {
  const { load, shape } = PAGES[path]
  const Page = lazy(load)
  return (
    <Suspense fallback={<Loading shape={shape} />}>
      <Page />
    </Suspense>
  )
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
  ...ROUTE_PATHS.map((path) => (path === '/' ? { index: true, element: element(path) } : { path: path.slice(1), element: element(path) })),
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
