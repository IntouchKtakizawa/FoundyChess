export class ImportError extends Error {
  override name = 'ImportError'
  readonly code: 'not-found' | 'rate-limited' | 'sign-in' | 'network' | 'format'
  /** Seconds to hold further requests back. Set on rate limits only. */
  readonly retryAfter?: number
  constructor(code: ImportError['code'], message: string, retryAfter?: number) {
    super(message)
    this.code = code
    if (retryAfter !== undefined) this.retryAfter = retryAfter
  }
}

/** Shared request rules: readable failures, and no automatic retry after a rate limit. */
export async function request(site: string, url: string, init: RequestInit = {}, fetcher: typeof fetch = fetch): Promise<Response> {
  let response: Response
  try {
    response = await fetcher(url, init)
  } catch (error) {
    if (init.signal?.aborted) throw error
    throw new ImportError('network', `${site} could not be reached. Check your connection and try again.`)
  }
  if (response.status === 429) {
    const wait = Number(response.headers.get('Retry-After'))
    // Lichess asks for a minute's pause after a 429; the header is often not readable across origins.
    throw new ImportError('rate-limited', `${site} is limiting requests. Wait ${wait > 0 ? `${wait} seconds` : 'a minute'} and try again.`, wait > 0 ? wait : 60)
  }
  return response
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
