import { assetUrl } from '@/utils'
import { EngineClient, EngineError, type EngineTransport, type SearchRequest, type SearchResult, type SearchUpdate } from './client'

const IDLE_MS = 90_000

export type EnginePhase = 'off' | 'loading' | 'ready' | 'failed'

/**
 * Owns the single engine worker for the whole app. It starts on the first search
 * and is terminated after a period without work, which returns its memory.
 */
export class EngineService {
  private client: EngineClient | null = null
  private idle: ReturnType<typeof setTimeout> | null = null
  private listeners = new Set<() => void>()
  private createTransport: () => EngineTransport
  private idleMs: number
  phase: EnginePhase = 'off'

  constructor(createTransport: () => EngineTransport, idleMs = IDLE_MS) {
    this.createTransport = createTransport
    this.idleMs = idleMs
  }

  get name(): string {
    return this.client?.name ?? 'Stockfish 19 lite'
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getPhase = (): EnginePhase => this.phase

  async search(request: SearchRequest, onUpdate?: (update: SearchUpdate) => void, signal?: AbortSignal): Promise<SearchResult> {
    const client = this.ensure()
    if (this.idle) clearTimeout(this.idle)
    try {
      return await client.search(request, onUpdate, signal)
    } finally {
      if (this.client === client) {
        if (!client.alive) this.release('failed')
        else if (!client.busy) this.scheduleRelease()
      }
    }
  }

  release(phase: EnginePhase = 'off'): void {
    if (this.idle) clearTimeout(this.idle)
    this.idle = null
    const client = this.client
    this.client = null
    client?.dispose()
    this.setPhase(phase)
  }

  private ensure(): EngineClient {
    if (this.client?.alive) return this.client
    this.setPhase('loading')
    const client = this.connect()
    this.client = client
    // A cancelled search ends for its caller at once but for the engine a little later.
    client.onIdle = () => this.client === client && this.scheduleRelease()
    client.whenReady().then(
      () => this.client === client && this.setPhase('ready'),
      () => this.client === client && this.setPhase('failed'),
    )
    return client
  }

  /** The browser can refuse to create a worker at all. That is a failure like any other. */
  private connect(): EngineClient {
    try {
      return new EngineClient(this.createTransport())
    } catch {
      this.setPhase('failed')
      throw new EngineError('Your browser did not allow Stockfish to start.')
    }
  }

  private scheduleRelease(): void {
    if (this.idle) clearTimeout(this.idle)
    this.idle = setTimeout(() => {
      if (this.client && !this.client.busy) this.release()
    }, this.idleMs)
  }

  private setPhase(phase: EnginePhase): void {
    if (this.phase === phase) return
    this.phase = phase
    for (const listener of this.listeners) listener()
  }
}

export const createEngineWorker = () => new Worker(assetUrl('engine/stockfish-19-lite-single.js')) as unknown as EngineTransport

export const engine = new EngineService(createEngineWorker)
