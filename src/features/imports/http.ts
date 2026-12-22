import type { Platform } from './accounts'
import { cooldownLeft, noteRateLimit } from './cooldown'

export class ImportError extends Error {
  override name = 'ImportError'
  readonly code: 'not-found' | 'rate-limited' | 'sign-in' | 'network' | 'offline' | 'format'
  /** Seconds to hold further requests back. Set on rate limits only. */
  readonly retryAfter?: number
  constructor(code: ImportError['code'], message: string, retryAfter?: number) {
    super(message)
    this.code = code
    if (retryAfter !== undefined) this.retryAfter = retryAfter
  }
}

type Site = 'Lichess' | 'Chess.com'
const PLATFORMS: Record<Site, Platform> = { Lichess: 'lichess', 'Chess.com': 'chesscom' }
const isSite = (site: string): site is Site => Object.hasOwn(PLATFORMS, site)

/** Lichess asks for a full minute's pause after a 429, whatever else the reply says. */
const MIN_WAIT: Record<Site, number> = { Lichess: 60, 'Chess.com': 1 }
const DEFAULT_WAIT = 60

const limited = (site: string, seconds: number) =>
  new ImportError('rate-limited', `${site} is limiting requests. Wait ${seconds === 60 ? 'a minute' : `${seconds} seconds`} and try again.`, seconds)

/** Settles with the promise, or fails at once when the signal fires. */
function unlessAborted<T>(promise: Promise<T>, signal?: AbortSignal | null): Promise<T> {
  if (!signal) return promise
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(signal.reason as Error)
    if (signal.aborted) return stop()
    signal.addEventListener('abort', stop, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop))
  })
}

const lines = new Map<Platform, Promise<void>>()

/** Both sites ask for one request at a time, so every caller waits here for the one before it. */
async function inTurn<T>(platform: Platform, signal: AbortSignal | null | undefined, task: () => Promise<T>): Promise<T> {
  const before = lines.get(platform) ?? Promise.resolve()
  let release!: () => void
  const mine = new Promise<void>((resolve) => (release = resolve))
  lines.set(platform, before.then(() => mine))
  try {
    await unlessAborted(before, signal)
    return await unlessAborted(task(), signal)
  } finally {
    release()
  }
}

/** A server that stops answering must not hold the line for everybody behind it. */
const STALLED_AFTER = 45_000

/**
 * Sends one request and reads its reply with `use`. The next request to the same site starts only
 * once `use` is done, because a reply still being received counts as a request in progress. After a
 * rate limit nothing is sent until the wait is over, and nothing is ever repeated automatically.
 * `alive` tells the watchdog that data is still arriving.
 */
export function requestWith<T>(site: string, url: string, init: RequestInit, use: (response: Response, alive: () => void) => Promise<T>, fetcher: typeof fetch = fetch): Promise<T> {
  const run = async () => {
    const { signal } = init
    const platform = isSite(site) ? PLATFORMS[site] : null
    const left = platform ? cooldownLeft(platform) : 0
    if (left) throw limited(site, left)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ImportError('offline', `You are offline, so ${site} cannot be reached. The games in your library still work.`)
    }
    const own = new AbortController()
    const stop = () => own.abort(signal?.reason)
    signal?.addEventListener('abort', stop, { once: true })
    if (signal?.aborted) stop()
    let timer: ReturnType<typeof setTimeout> | undefined
    const alive = () => {
      clearTimeout(timer)
      timer = setTimeout(() => own.abort(), STALLED_AFTER)
    }
    alive()
    try {
      let response: Response
      try {
        response = await fetcher(url, { ...init, signal: own.signal })
      } catch (error) {
        if (signal?.aborted) throw error
        throw new ImportError('network', own.signal.aborted ? `${site} did not answer in time. Try again later.` : `${site} could not be reached. Check your connection and try again.`)
      }
      if (response.status === 429) {
        // The header is often not readable across origins.
        const asked = Number(response.headers.get('Retry-After'))
        const error = limited(site, Math.max(isSite(site) ? MIN_WAIT[site] : 1, asked > 0 ? Math.ceil(asked) : DEFAULT_WAIT))
        if (platform) noteRateLimit(platform, error)
        throw error
      }
      alive()
      return await use(response, alive)
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
    }
  }
  return isSite(site) ? inTurn(PLATFORMS[site], init.signal, run) : run()
}

/** The same for replies that are read in one go. The body has arrived in full when this resolves. */
export function request(site: string, url: string, init: RequestInit = {}, fetcher?: typeof fetch): Promise<Response> {
  return requestWith(
    site,
    url,
    init,
    async (response) => {
      if (!response.body) return response
      const body = await readBody(site, init.signal, () => response.arrayBuffer())
      return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers })
    },
    fetcher,
  )
}

/** Reads a reply's body, reporting a connection that drops part way like any other network failure. */
export async function readBody<T>(site: string, signal: AbortSignal | null | undefined, read: () => Promise<T>): Promise<T> {
  try {
    return await read()
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ImportError('network', `${site} sent an incomplete reply. Try again.`)
  }
}

/** For replies that are neither a success nor a case the caller knows. */
export function serverError(site: string, status: number): ImportError {
  return new ImportError('network', `${site} answered with an error (${status}).${status >= 500 ? ' The problem is on their side. Try again in a few minutes.' : ''}`)
}
