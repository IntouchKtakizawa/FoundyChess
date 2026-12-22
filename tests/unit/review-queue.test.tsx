import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { BatchReview } from '@/components/library/BatchReview'
import { ReviewQueueStatus } from '@/components/library/ReviewQueueStatus'
import { AccountProvider, useCollection } from '@/contexts/AccountContext'
import { ReviewQueueProvider, timeLeft } from '@/contexts/ReviewQueueContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import { ToastProvider } from '@/contexts/ToastContext'
import { METHOD_VERSION } from '@/features/analysis/method'
import { needsReview, planReviews } from '@/features/analysis/plan'
import { MIN_TIMED_POSITIONS, ReviewQueue, type ReviewStored } from '@/features/analysis/queue'
import type { RunOptions } from '@/features/analysis/runner'
import { SearchCancelled } from '@/features/engine/client'
import type { Store } from '@/services/store'
import type { StoredGame, StoredReview } from '@/types'
import { freshStore, reviewedMove, storedGame, storedReview } from '../helpers'

const reviewOf = (game: StoredGame, change: Partial<StoredReview> = {}) =>
  storedReview({ id: game.id, gameId: game.id, methodVersion: METHOD_VERSION, moves: Array.from({ length: game.plies }, () => reviewedMove()), ...change })
const game = (id: string, change: Partial<StoredGame> = {}) => storedGame({ id, white: `White ${id}`, black: `Black ${id}`, ...change })

/** Reviews that finish, fail or wait exactly when the test says so. */
function desk() {
  const jobs: { game: StoredGame; options: RunOptions; finish: () => void; fail: (error: Error) => void }[] = []
  const review: ReviewStored = (item, preset, options) =>
    new Promise((resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new SearchCancelled()))
      jobs.push({ game: item, options, finish: () => resolve(reviewOf(item, { preset })), fail: reject })
    })
  let now = 0
  const queue = new ReviewQueue(async () => review, () => now)
  const job = async (count: number) => {
    await vi.waitFor(() => expect(jobs).toHaveLength(count))
    return jobs[count - 1]!
  }
  return { queue, jobs, job, pass: (ms: number) => void (now += ms) }
}
const filled = async (...games: StoredGame[]): Promise<Store> => {
  const store = freshStore('queue')
  await store.put('games', ...games)
  return store
}

describe('choosing games to review', () => {
  it('takes finished games newest first, with undated ones at the end', () => {
    const plan = planReviews([game('undated', { playedAt: 0 }), game('old', { playedAt: 5 }), game('new', { playedAt: 9 }), game('open', { result: '*' }), game('none', { plies: 0 })], [], 'quick')
    expect(plan.games.map(({ id }) => id)).toEqual(['new', 'old', 'undated'])
    expect(plan).toMatchObject({ fresh: 3, renewed: 0, unfinished: 1, empty: 1 })
  })

  it('leaves reviews of the same or greater depth alone and never trades depth for a newer method', () => {
    const one = game('a')
    expect(needsReview(one, undefined, 'quick')).toBe(true)
    expect(needsReview(one, reviewOf(one, { depth: 13 }), 'standard')).toBe(false)
    expect(needsReview(one, reviewOf(one, { depth: 13 }), 'quick')).toBe(false)
    expect(needsReview(one, reviewOf(one, { depth: 13 }), 'deep')).toBe(true)
    expect(needsReview(one, reviewOf(one, { depth: 13, methodVersion: METHOD_VERSION - 1 }), 'standard')).toBe(true)
    expect(needsReview(one, reviewOf(one, { depth: 13, methodVersion: METHOD_VERSION - 1 }), 'quick')).toBe(false)
    // The moves were changed after the review.
    expect(needsReview({ ...one, plies: 8 }, reviewOf(one, { depth: 16 }), 'quick')).toBe(true)
  })

  it('has nothing to do in an empty library', () => {
    expect(planReviews([], [], 'deep')).toEqual({ games: [], fresh: 0, renewed: 0, upToDate: 0, unfinished: 0, empty: 0 })
  })
})

describe('the review queue', () => {
  it('saves each review at once, notes failures and goes on', async () => {
    const games = [game('a'), game('b'), game('c')]
    const store = await filled(...games)
    const { queue, job } = desk()
    queue.start(store, games, 'quick')
    ;(await job(1)).finish()
    const second = await job(2)
    expect((await store.load('reviews')).map(({ gameId }) => gameId)).toEqual(['a'])
    second.fail(new Error('This PGN cannot be read.'))
    ;(await job(3)).finish()
    await vi.waitFor(() => expect(queue.getState().status).toBe('finished'))
    expect(queue.getState()).toMatchObject({ saved: 2, total: 3, failures: [{ gameId: 'b', label: 'White b vs Black b', message: 'This PGN cannot be read.' }] })
  })

  it('keeps what was evaluated through a pause, and forgets the rest when cancelled', async () => {
    const games = [game('a'), game('b')]
    const store = await filled(...games)
    const { queue, jobs, job } = desk()
    queue.start(store, games, 'quick')
    const first = await job(1)
    queue.pause()
    expect(first.options.signal!.aborted).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(queue.getState()).toMatchObject({ status: 'paused', failures: [] })
    queue.resume()
    const again = await job(2)
    expect(again.game.id).toBe('a')
    expect(again.options.found).toBe(first.options.found)
    queue.cancel()
    expect(again.options.signal!.aborted).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(jobs).toHaveLength(2)
    expect(queue.getState().status).toBe('idle')
    expect(await store.load('reviews')).toEqual([])
  })

  it('starts over when the moves were edited during a pause or during the review', async () => {
    const one = game('a')
    const store = await filled(one)
    const { queue, job } = desk()
    queue.start(store, [one], 'quick')
    const first = await job(1)
    first.options.found!.push({} as never)
    queue.pause()
    await store.put('games', { ...one, pgn: '1. d4 d5 *', updatedAt: Date.now() })
    queue.resume()
    const second = await job(2)
    expect(second.options.found).toEqual([])
    expect(second.game.pgn).toBe('1. d4 d5 *')
    await store.put('games', { ...one, pgn: '1. c4 c5 *', updatedAt: Date.now() })
    second.finish()
    const third = await job(3)
    expect(await store.load('reviews')).toEqual([])
    expect(third.game.pgn).toBe('1. c4 c5 *')
    third.finish()
    await vi.waitFor(() => expect(queue.getState()).toMatchObject({ status: 'finished', saved: 1 }))
  })

  it('counts a review that was being saved when the queue was paused', async () => {
    const games = [game('a'), game('b')]
    const store = await filled(...games)
    const saving: (() => void)[] = []
    const slow: Pick<Store, 'load' | 'put'> = {
      load: (kind) => store.load(kind),
      put: async (kind, ...records) => {
        await new Promise<void>((resolve) => saving.push(resolve))
        await store.put(kind, ...records)
      },
    }
    const { queue, job } = desk()
    queue.start(slow, games, 'quick')
    ;(await job(1)).finish()
    await vi.waitFor(() => expect(saving).toHaveLength(1))
    queue.pause()
    queue.resume()
    saving[0]!()
    const next = await job(2)
    expect(next.game.id).toBe('b')
    expect(queue.getState()).toMatchObject({ saved: 1, skipped: 0 })
    queue.cancel()
  })

  it('skips games that were deleted or reviewed more deeply while they waited', async () => {
    const games = [game('a'), game('b'), game('c')]
    const store = await filled(...games)
    const { queue, job } = desk()
    queue.start(store, games, 'quick')
    const first = await job(1)
    await store.remove('games', 'b')
    // The user reviewed the game in work by hand, and deeper.
    await store.put('reviews', reviewOf(games[0]!, { depth: 16 }))
    first.finish()
    const last = await job(2)
    expect(last.game.id).toBe('c')
    last.finish()
    await vi.waitFor(() => expect(queue.getState()).toMatchObject({ status: 'finished', saved: 1, skipped: 2 }))
    expect((await store.load('reviews')).find((review) => review.gameId === 'a')!.depth).toBe(16)
  })

  it('pauses when the engine itself does not work', async () => {
    const games = ['a', 'b', 'c', 'd'].map((id) => game(id))
    const { queue, job } = desk()
    queue.start(await filled(...games), games, 'quick')
    for (const count of [1, 2, 3]) (await job(count)).fail(Object.assign(new Error('Stockfish could not be loaded.'), { name: 'EngineError' }))
    await vi.waitFor(() => expect(queue.getState().status).toBe('paused'))
    expect(queue.getState().problem).toMatch(/several times in a row/)
    expect(queue.getState().failures).toHaveLength(3)
  })

  it('states the time left only from its own measurements, without waits', async () => {
    const games = [game('a', { plies: 29 }), game('b', { plies: 29 })]
    const { queue, job, pass } = desk()
    queue.start(await filled(...games), games, 'quick')
    const { options } = await job(1)
    options.onWait!(false)
    options.onProgress!(0, 30)
    for (let done = 1; done <= MIN_TIMED_POSITIONS; done += 1) {
      expect(queue.getState().remainingMs).toBeNull()
      if (done === 10) {
        options.onWait!(true)
        expect(queue.getState().waiting).toBe(true)
        pass(3_600_000)
        options.onWait!(false)
        options.onProgress!(9, 30)
      }
      pass(3000)
      options.onProgress!(done, 30)
    }
    // 10 positions of this game and 30 of the next, 3 seconds each.
    expect(queue.getState().remainingMs).toBe(120_000)
    expect(timeLeft(queue.getState())).toBe('about 2 min left')
    queue.cancel()
  })
})

describe('the batch review control', () => {
  function Library() {
    return <BatchReview games={useCollection('games') ?? []} />
  }
  const open = async (queue: ReviewQueue, ...games: StoredGame[]) => {
    const store = await filled(...games)
    render(
      <MemoryRouter>
        <AccountProvider loader={null} guest={store}>
          <SettingsProvider>
            <ToastProvider>
              <ReviewQueueProvider queue={queue}>
                <ReviewQueueStatus />
                <Library />
              </ReviewQueueProvider>
            </ToastProvider>
          </SettingsProvider>
        </AccountProvider>
      </MemoryRouter>,
    )
    return store
  }

  it('reviews the unreviewed games and reports the outcome', async () => {
    const user = userEvent.setup()
    const { queue, job } = desk()
    await open(queue, game('a', { playedAt: 2 }), game('b', { playedAt: 1 }), game('c', { result: '*' }))
    await user.click(await screen.findByRole('button', { name: 'Review 2 unreviewed games' }))
    expect(screen.getByText(/Reviewing 1 of 2/, { selector: 'section span' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Game reviews: 1 of 2/ })).toHaveAttribute('href', '/library')
    const first = await job(1)
    act(() => first.finish())
    const second = await job(2)
    await user.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByText(', paused')).toBeInTheDocument()
    expect(second.options.signal!.aborted).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Resume' }))
    const third = await job(3)
    act(() => third.fail(new Error('No evaluation.')))
    expect(await screen.findByText('1 review saved')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'White b vs Black b' })).toHaveAttribute('href', '/analysis?game=b')
    expect(screen.queryByRole('link', { name: /Game reviews/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findByRole('button', { name: 'Review 1 unreviewed game' })).toBeEnabled()
  })

  it('explains what is left out, and shows nothing without its provider', async () => {
    const { queue } = desk()
    const store = await open(queue, game('a'), game('b', { result: '*' }), game('c', { plies: 0 }))
    await act(() => store.put('reviews', reviewOf(game('a'), { depth: 16 })))
    expect(await screen.findByRole('button', { name: 'Nothing to review' })).toBeDisabled()
    expect(screen.getByText(/1 game here already reviewed at this depth or deeper. Left out: 1 unfinished, 1 without moves./)).toBeInTheDocument()

    const { container } = render(
      <AccountProvider loader={null} guest={store}>
        <BatchReview games={[game('a')]} />
        <ReviewQueueStatus />
      </AccountProvider>,
    )
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
