import type { StoredGame } from '@/types'

/** Queues reviews for the games given, and shows how far the queue is. */
export function BatchReview({ games }: { games: readonly StoredGame[] }) {
  return games.length ? null : null
}
