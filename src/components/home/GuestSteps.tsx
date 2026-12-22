import { Link } from 'react-router'
import { Card } from '@/components/ui'

const STEPS = [
  { title: 'Import your games', note: 'Lichess, Chess.com or a PGN file. Fills results, openings, time controls and imported ratings.', to: '/import', action: 'Import games' },
  { title: 'Analyse one', note: 'Stockfish runs in your browser. Fills accuracy, its trend and mistake training.', to: '/analysis', action: 'Open analysis' },
  { title: 'Solve a puzzle', note: 'Sets your puzzle level and starts a practice streak.', to: '/puzzles?mode=daily', action: 'Daily puzzle' },
]

/** For a first visit: what to do, and which parts of the dashboard each step fills. */
export function GuestSteps() {
  return (
    <Card title="Your dashboard is empty">
      <p className="mb-1 text-sm text-muted">No numbers are shown until they come from your own games and practice.</p>
      <ul data-testid="guest-steps">
        {STEPS.map((step) => (
          <li key={step.to} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line py-2.5 last:border-0 last:pb-0">
            <span className="min-w-0 flex-1 basis-48">
              <span className="block text-sm font-medium">{step.title}</span>
              <span className="block text-[0.8125rem] text-muted">{step.note}</span>
            </span>
            <Link to={step.to} className="text-sm font-medium text-accent-text underline underline-offset-4">
              {step.action}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
