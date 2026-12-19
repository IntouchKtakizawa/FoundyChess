export class ImportError extends Error {
  override name = 'ImportError'
  readonly code: 'not-found' | 'rate-limited' | 'sign-in' | 'network' | 'format'
  constructor(code: ImportError['code'], message: string) {
    super(message)
    this.code = code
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
    throw new ImportError('rate-limited', `${site} is limiting requests. Wait ${wait > 0 ? `${wait} seconds` : 'a minute'} and try again.`)
  }
  return response
}
