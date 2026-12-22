import { Link } from 'react-router'
import { Section } from '@/components/ui'

const STEPS = [
  { title: 'Import your games', note: 'Lichess, Chess.com or a PGN file. Gives results, openings and ratings.', to: '/import', action: 'Import games' },
  { title: 'Analyse one', note: 'Stockfish runs in your browser. Gives accuracy and your mistakes as exercises.', to: '/analysis', action: 'Open analysis' },
  { title: 'Follow your plan', note: 'After five reviewed games, training is ranked by what costs you most.', to: '/training', action: 'Open training' },
]

/** For a first visit: what to do, and what each step gives. */
export function GuestSteps() {
  return (
    <Section title="First steps">
      <ol data-testid="guest-steps" className="border-t border-line">
        {STEPS.map((step, index) => (
          <li key={step.to} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line py-2">
            <span aria-hidden className="stat-num text-sm text-muted">{index + 1}</span>
            <span className="min-w-0">
              <span className="block text-sm font-medium">{step.title}</span>
              <span className="block text-[0.8125rem] text-muted">{step.note}</span>
            </span>
            <Link to={step.to} className="inline-flex items-center text-sm font-medium text-accent-text underline underline-offset-4 pointer-coarse:min-h-[44px]">
              {step.action}
            </Link>
          </li>
        ))}
      </ol>
    </Section>
  )
}
