import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyArt, type ArtKind } from '@/components/ui/ChessArt'
import { buttonClass } from '@/components/ui'

const STEPS: { n: number; kind: ArtKind; title: string; text: string; to: string; cta: string; primary?: boolean }[] = [
  { n: 1, kind: 'import', title: 'Bring your games', text: 'Pull them from Lichess or Chess.com by username, or paste a PGN. They are stored in this browser.', to: '/import', cta: 'Import games', primary: true },
  { n: 2, kind: 'analysis', title: 'Let Stockfish review them', text: 'Every move gets a grade and a better alternative, worked out on your device. Open any game and start a review.', to: '/analysis', cta: 'Open the analysis board' },
  { n: 3, kind: 'training', title: 'Train what it finds', text: 'Your own mistakes become exercises, and the openings you play go on a spaced-repetition schedule.', to: '/training', cta: 'See the training' },
]

/** Three honest first steps for someone with no data yet. */
export function GuestSteps() {
  return (
    <section aria-labelledby="first-steps">
      <h2 id="first-steps" className="eyebrow mb-3">Three steps to your first review</h2>
      <ol className="stagger grid gap-4 md:grid-cols-3">
        {STEPS.map((step) => (
          <li key={step.n} className="panel relative flex flex-col overflow-hidden p-5">
            <span aria-hidden className="stat-num pointer-events-none absolute top-1 right-4 text-[5rem] leading-none text-accent/15">{step.n}</span>
            <EmptyArt kind={step.kind} className="-mt-1 -ml-3 h-24" />
            <h3 className="display mt-2 text-lg">{step.title}</h3>
            <p className="mt-1.5 flex-1 text-sm text-muted">{step.text}</p>
            <Link to={step.to} className={buttonClass(step.primary ? 'primary' : 'secondary', 'md', 'mt-4 self-start')}>
              {step.cta}
              <ArrowRight size={16} aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}
