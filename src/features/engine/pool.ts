import { EngineClient, EngineError, SearchCancelled, type EngineTimeouts, type EngineTransport, type SearchRequest, type SearchResult, type SearchUpdate } from './client'

export type Search = (request: SearchRequest, onUpdate?: (update: SearchUpdate) => void, signal?: AbortSignal) => Promise<SearchResult>

/**
 * A few engines that work side by side on one review. They are separate from the live
 * engine, start on their first search and live until `dispose`.
 *
 * An engine that has failed is replaced on its next search. Whoever uses the pool decides
 * whether to ask again, because work that relied on the old hash table has to start over.
 */
export class EnginePool {
  /** One search function per engine. Each handles one search at a time. */
  readonly engines: readonly Search[]
  name = 'Stockfish 19 lite'
  private clients: (EngineClient | null)[]
  private createTransport: () => EngineTransport
  private timeouts: EngineTimeouts
  private disposed = false

  constructor(createTransport: () => EngineTransport, size: number, timeouts: EngineTimeouts = {}) {
    this.createTransport = createTransport
    this.timeouts = timeouts
    this.clients = Array.from({ length: Math.max(1, size) }, () => null)
    this.engines = this.clients.map((_, index): Search => async (request, onUpdate, signal) => {
      const client = this.ensure(index)
      const result = await client.search(request, onUpdate, signal)
      this.name = client.name
      return result
    })
  }

  dispose(): void {
    this.disposed = true
    for (const client of this.clients) client?.dispose()
    this.clients.fill(null)
  }

  private ensure(index: number): EngineClient {
    if (this.disposed) throw new SearchCancelled()
    const known = this.clients[index]
    if (known?.alive) return known
    try {
      return (this.clients[index] = new EngineClient(this.createTransport(), this.timeouts))
    } catch {
      throw new EngineError('Your browser did not allow Stockfish to start.')
    }
  }
}
