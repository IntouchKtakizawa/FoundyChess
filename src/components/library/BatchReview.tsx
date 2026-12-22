import { Pause, Play, ScanSearch } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button, ProgressBar, Select, Skeleton } from '@/components/ui'
import { useCollection, useStore } from '@/contexts/AccountContext'
import { queuePosition, timeLeft, useReviewQueue } from '@/contexts/ReviewQueueContext'
import { useSettings } from '@/contexts/SettingsContext'
import { planReviews, type ReviewPlan } from '@/features/analysis/plan'
import { REVIEW_PRESETS } from '@/features/analysis/presets'
import type { QueueState, ReviewQueue } from '@/features/analysis/queue'
import type { ReviewDepth, StoredGame } from '@/types'
import { plural } from '@/utils'

const ROW = 'flex flex-wrap items-center gap-x-4 gap-y-2'

/** Queues reviews for the games given, and shows how far the queue is. */
export function BatchReview({ games }: { games: readonly StoredGame[] }) {
  const review = useReviewQueue()
  if (!review || (!games.length && review.state.status === 'idle')) return null
  const { queue, state } = review
  return (
    <section aria-label="Review several games" className="border-y border-line py-2.5 text-sm">
      {state.status === 'idle' ? <Offer games={games} queue={queue} /> : state.status === 'finished' ? <Result queue={queue} state={state} /> : <Progress queue={queue} state={state} />}
    </section>
  )
}

function Offer({ games, queue }: { games: readonly StoredGame[]; queue: ReviewQueue }) {
  const { settings } = useSettings()
  const store = useStore()
  const reviews = useCollection('reviews')
  const [preset, setPreset] = useState<ReviewDepth>(settings.reviewDepth)
  const plan = useMemo(() => (reviews ? planReviews(games, reviews, preset) : null), [games, preset, reviews])
  if (!plan) return <Skeleton className="h-10" />
  const count = plan.games.length
  return (
    <div className={ROW}>
      <p className="min-w-0 flex-1 basis-64 text-muted">{describe(plan)}</p>
      <div className="flex items-center gap-2">
        <Select label="Review depth" hideLabel value={preset} onChange={(event) => setPreset(event.target.value as ReviewDepth)}>
          {Object.entries(REVIEW_PRESETS).map(([value, { label, depth }]) => (
            <option key={value} value={value}>{`${label}, depth ${depth}`}</option>
          ))}
        </Select>
        <Button icon={ScanSearch} disabled={!count} onClick={() => queue.start(store, plan.games, preset)}>
          {count ? `Review ${plural(count, plan.renewed ? 'game' : 'unreviewed game')}` : 'Nothing to review'}
        </Button>
      </div>
    </div>
  )
}

function describe({ games, fresh, renewed, upToDate, unfinished, empty }: ReviewPlan): string {
  const parts: string[] = []
  if (!games.length) parts.push(upToDate ? `${plural(upToDate, 'game')} here already reviewed at this depth or deeper.` : 'No finished games here to review.')
  else if (!renewed) parts.push('Runs in the background, newest games first. Each review is saved as soon as it is done.')
  else parts.push(`${fresh ? `${fresh.toLocaleString('en')} not reviewed yet, ` : ''}${renewed.toLocaleString('en')} reviewed with less depth or an older method.`)
  const left = [unfinished && `${unfinished.toLocaleString('en')} unfinished`, empty && `${empty.toLocaleString('en')} without moves`].filter(Boolean)
  if (left.length) parts.push(`Left out: ${left.join(', ')}.`)
  return parts.join(' ')
}

function Progress({ queue, state }: { queue: ReviewQueue; state: QueueState }) {
  const { current, failures, problem, saved, skipped, total } = state
  const paused = state.status === 'paused'
  const left = timeLeft(state)
  const note = paused ? 'paused' : state.waiting ? 'waiting for the review you started' : (left ?? 'measuring the time needed')
  return (
    <div className="space-y-2">
      <div className={ROW}>
        <p className="min-w-0 flex-1 basis-64">
          <span className="font-medium tabular-nums">Reviewing {queuePosition(state)}</span>
          <span className="text-muted">, {note}</span>
          {current && <span className="block truncate text-[0.8125rem] text-muted">{current.label}</span>}
        </p>
        <div className="flex items-center gap-2">
          {paused ? (
            <Button size="sm" icon={Play} onClick={() => queue.resume()}>Resume</Button>
          ) : (
            <Button size="sm" icon={Pause} onClick={() => queue.pause()}>Pause</Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => queue.cancel()}>Cancel</Button>
        </div>
      </div>
      <ProgressBar value={(saved + skipped + failures.length + (current?.progress ?? 0)) / total} label="Progress of the reviews" />
      {problem && <p role="alert" className="text-blunder">{problem}</p>}
      <Failures state={state} />
    </div>
  )
}

function Result({ queue, state }: { queue: ReviewQueue; state: QueueState }) {
  const { failures, saved, skipped } = state
  return (
    <div className="space-y-2">
      <div className={ROW}>
        <p className="min-w-0 flex-1 basis-64">
          <span className="font-medium">{plural(saved, 'review')} saved</span>
          <span className="text-muted">
            {failures.length ? `, ${failures.length} failed` : ''}
            {skipped ? `, ${skipped} skipped because the game was deleted or reviewed meanwhile` : ''}
          </span>
        </p>
        <Button size="sm" onClick={() => queue.cancel()}>Done</Button>
      </div>
      <Failures state={state} />
    </div>
  )
}

function Failures({ state: { failures } }: { state: QueueState }) {
  if (!failures.length) return null
  return (
    <details className="text-[0.8125rem]">
      <summary className="cursor-pointer text-muted hover:text-text">{plural(failures.length, 'game')} could not be reviewed</summary>
      <ul className="mt-1 divide-y divide-line">
        {failures.map(({ gameId, label, message }) => (
          <li key={gameId} className="flex flex-wrap gap-x-3 py-1.5">
            <Link to={`/analysis?game=${encodeURIComponent(gameId)}`} className="font-medium underline decoration-line-strong underline-offset-4">{label}</Link>
            <span className="text-muted">{message}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}
