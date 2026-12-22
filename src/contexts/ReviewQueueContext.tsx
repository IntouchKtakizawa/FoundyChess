import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ReviewQueue, type QueueState } from '@/features/analysis/queue'
import { plural } from '@/utils'
import { useStore } from './AccountContext'
import { useToast } from './ToastContext'

const ReviewQueueContext = createContext<ReviewQueue | null>(null)

/** The review code is loaded with the first review and is not part of the first page view. */
const createQueue = () => new ReviewQueue(() => import('@/features/analysis/reviewStored').then((module) => module.reviewStored))

/** Keeps the review queue going while the user moves between pages. */
export function ReviewQueueProvider({ children, queue: given }: { children: ReactNode; queue?: ReviewQueue }) {
  const [queue] = useState(() => given ?? createQueue())
  const store = useStore()
  const notify = useToast()

  // Another account has other games, so its library must not receive these reviews.
  useEffect(() => () => queue.cancel(), [queue, store])

  useEffect(() => {
    let before = queue.getState().status
    return queue.subscribe(() => {
      const { status, saved, failures, problem } = queue.getState()
      if (status === before) return
      before = status
      if (problem) notify(problem, { tone: 'error' })
      if (status !== 'finished') return
      if (failures.length) notify(`${plural(saved, 'review')} saved, ${failures.length} failed. The library lists what went wrong.`, { tone: 'error' })
      else notify(`${plural(saved, 'review')} finished and saved`)
    })
  }, [notify, queue])

  return <ReviewQueueContext value={queue}>{children}</ReviewQueueContext>
}

const noQueue = { subscribe: () => () => {}, getState: () => null }

/** Null outside the provider, for example in tests of a single page. */
export function useReviewQueue(): { queue: ReviewQueue; state: QueueState } | null {
  const queue = useContext(ReviewQueueContext)
  const { subscribe, getState } = queue ?? noQueue
  const state = useSyncExternalStore<QueueState | null>(subscribe, getState)
  return queue && state ? { queue, state } : null
}

/** "3 of 20": the number of the game in work. */
export function queuePosition({ saved, skipped, failures, total }: QueueState): string {
  return `${Math.min(total, saved + skipped + failures.length + 1)} of ${total}`
}

/** Null while too little was measured to say anything. */
export function timeLeft({ remainingMs }: QueueState): string | null {
  if (remainingMs === null) return null
  const minutes = Math.round(remainingMs / 60_000)
  if (minutes < 1) return 'less than a minute left'
  if (minutes < 60) return `about ${minutes} min left`
  return `about ${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''} left`
}
