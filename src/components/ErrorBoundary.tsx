import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from './ui'

/** Keeps a failure inside one page. Resets when the route changes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page failed', error, info.componentStack)
  }

  override render() {
    const { error } = this.state
    if (!error) return this.props.children
    // After a deployment, open tabs may ask for script files that no longer exist.
    const stale = /dynamically imported module|Importing a module script failed|error loading/i.test(error.message)
    return (
      <div role="alert" className="panel max-w-lg p-6">
        <h1 className="display text-xl">{stale ? 'A newer version is available' : 'This page ran into a problem'}</h1>
        <p className="mt-2 text-muted">
          {stale ? 'Reload to continue with the current version.' : 'Your saved games and progress are not affected. Reloading usually helps.'}
        </p>
        {!stale && <p className="mt-3 font-mono text-[0.8125rem] text-faint">{error.message}</p>}
        <div className="mt-5 flex gap-2">
          <Button variant="primary" onClick={() => window.location.reload()}>
            Reload
          </Button>
          {!stale && <Button onClick={() => this.setState({ error: null })}>Try again</Button>}
        </div>
      </div>
    )
  }
}
