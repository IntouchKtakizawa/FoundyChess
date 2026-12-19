import { openDB, type IDBPDatabase } from 'idb'
import type { PuzzleAttempt, RepertoireLine, StoredGame, StoredReview, SyncRecord, TrainingSession } from '@/types'

export interface MetaRecord extends SyncRecord {
  value: Record<string, unknown>
}

export interface Collections {
  games: StoredGame
  reviews: StoredReview
  attempts: PuzzleAttempt
  repertoire: RepertoireLine
  sessions: TrainingSession
  meta: MetaRecord
}

export type Kind = keyof Collections
export const KINDS: readonly Kind[] = ['games', 'reviews', 'attempts', 'repertoire', 'sessions', 'meta']

const VERSION = 1
const OUTBOX = 'outbox'
const SYNC = 'sync'

export interface OutboxEntry {
  key: string
  kind: Kind
  id: string
}

/**
 * Local-first storage. Every profile (guest, or one signed-in account) has its
 * own database, so accounts on a shared computer never see each other's data.
 * Reads are served from memory; writes go to IndexedDB first and then notify.
 */
export class Store {
  readonly profile: string
  private db: Promise<IDBPDatabase>
  private cache = new Map<Kind, readonly SyncRecord[]>()
  private loading = new Map<Kind, Promise<void>>()
  private listeners = new Map<Kind, Set<() => void>>()
  private writeListeners = new Set<() => void>()
  /** Tells other tabs with the same profile which collections changed. */
  private tabs: BroadcastChannel | null

  constructor(profile: string) {
    this.profile = profile
    this.tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(`foundychess:${profile}`)
    if (this.tabs) this.tabs.onmessage = (event: MessageEvent<Kind[]>) => void this.reload(event.data)
    this.db = openDB(`foundychess:${profile}`, VERSION, {
      upgrade(db) {
        for (const kind of KINDS) db.createObjectStore(kind, { keyPath: 'id' })
        db.createObjectStore(OUTBOX, { keyPath: 'key' })
        db.createObjectStore(SYNC)
      },
    })
  }

  /** Records that are not deleted, or undefined until the first load finishes. */
  snapshot<K extends Kind>(kind: K): readonly Collections[K][] | undefined {
    return this.cache.get(kind) as readonly Collections[K][] | undefined
  }

  subscribe(kind: Kind, listener: () => void): () => void {
    const set = this.listeners.get(kind) ?? new Set()
    set.add(listener)
    this.listeners.set(kind, set)
    if (!this.cache.has(kind)) void this.load(kind)
    return () => set.delete(listener)
  }

  /** Called after any local write that still has to reach the cloud. */
  onLocalWrite(listener: () => void): () => void {
    this.writeListeners.add(listener)
    return () => this.writeListeners.delete(listener)
  }

  async load<K extends Kind>(kind: K): Promise<readonly Collections[K][]> {
    if (!this.cache.has(kind)) {
      let pending = this.loading.get(kind)
      if (!pending) {
        pending = this.db
          .then((db) => db.getAll(kind))
          .then((records: SyncRecord[]) => {
            if (!this.cache.has(kind)) this.publish(kind, records.filter((record) => !record.deleted))
          })
          .finally(() => this.loading.delete(kind))
        this.loading.set(kind, pending)
      }
      await pending
    }
    return this.snapshot(kind)!
  }

  /**
   * A write always becomes the newest version of its record, even when the stored one
   * (possibly a deletion) came from a device whose clock runs ahead. Otherwise the next
   * sync would undo what the user just did.
   */
  async put<K extends Kind>(kind: K, ...records: Collections[K][]): Promise<void> {
    if (!records.length) return
    await this.load(kind)
    const db = await this.db
    const tx = db.transaction([kind, OUTBOX], 'readwrite')
    const written: Collections[K][] = []
    for (const record of records) {
      const existing = (await tx.objectStore(kind).get(record.id)) as SyncRecord | undefined
      const next = existing && existing.updatedAt >= record.updatedAt ? { ...record, updatedAt: existing.updatedAt + 1 } : record
      void tx.objectStore(kind).put(next)
      void tx.objectStore(OUTBOX).put({ key: `${kind}:${record.id}`, kind, id: record.id } satisfies OutboxEntry)
      written.push(next)
    }
    await tx.done
    this.mergeCache(kind, written)
    this.tabs?.postMessage([kind])
    for (const listener of this.writeListeners) listener()
  }

  /** Leaves a tombstone so that the deletion also reaches other devices. */
  async remove(kind: Kind, id: string): Promise<void> {
    await this.put(kind, { id, updatedAt: Date.now(), deleted: true } as Collections[typeof kind])
  }

  // ---- used by the sync engine -------------------------------------------

  /** Applies records from the cloud. The newer `updatedAt` wins; ties keep the local copy. */
  async applyRemote(kind: Kind, records: SyncRecord[]): Promise<number> {
    if (!records.length) return 0
    await this.load(kind)
    const db = await this.db
    const tx = db.transaction([kind, OUTBOX], 'readwrite')
    const applied: SyncRecord[] = []
    for (const record of records) {
      const local = (await tx.objectStore(kind).get(record.id)) as SyncRecord | undefined
      if (local && local.updatedAt >= record.updatedAt) continue
      void tx.objectStore(kind).put(record)
      void tx.objectStore(OUTBOX).delete(`${kind}:${record.id}`)
      applied.push(record)
    }
    await tx.done
    this.mergeCache(kind, applied)
    if (applied.length) this.tabs?.postMessage([kind])
    return applied.length
  }

  async pending(): Promise<{ entry: OutboxEntry; record: SyncRecord }[]> {
    const db = await this.db
    const entries = (await db.getAll(OUTBOX)) as OutboxEntry[]
    const out: { entry: OutboxEntry; record: SyncRecord }[] = []
    for (const entry of entries) {
      const record = (await db.get(entry.kind, entry.id)) as SyncRecord | undefined
      if (record) out.push({ entry, record })
    }
    return out
  }

  /** Clears outbox entries, unless the record changed again while it was uploading. */
  async markPushed(pushed: { entry: OutboxEntry; record: SyncRecord }[]): Promise<void> {
    const db = await this.db
    const tx = db.transaction([...KINDS, OUTBOX], 'readwrite')
    for (const { entry, record } of pushed) {
      const current = (await tx.objectStore(entry.kind).get(entry.id)) as SyncRecord | undefined
      if (current?.updatedAt === record.updatedAt) void tx.objectStore(OUTBOX).delete(entry.key)
    }
    await tx.done
  }

  async getSyncValue<T>(key: string): Promise<T | undefined> {
    return (await this.db).get(SYNC, key) as Promise<T | undefined>
  }

  async setSyncValue(key: string, value: unknown): Promise<void> {
    await (await this.db).put(SYNC, value, key)
  }

  async clear(): Promise<void> {
    const db = await this.db
    const tx = db.transaction([...KINDS, OUTBOX, SYNC], 'readwrite')
    for (const name of [...KINDS, OUTBOX, SYNC]) void tx.objectStore(name).clear()
    await tx.done
    for (const kind of KINDS) this.publish(kind, [])
    this.tabs?.postMessage([...KINDS])
  }

  async close(): Promise<void> {
    this.tabs?.close()
    ;(await this.db).close()
  }

  private async reload(kinds: readonly Kind[]): Promise<void> {
    const db = await this.db
    for (const kind of kinds) {
      if (!this.cache.has(kind)) continue
      const records = (await db.getAll(kind)) as SyncRecord[]
      this.publish(kind, records.filter((record) => !record.deleted))
    }
  }

  private mergeCache(kind: Kind, records: readonly SyncRecord[]): void {
    if (!records.length) return
    const byId = new Map((this.cache.get(kind) ?? []).map((record) => [record.id, record]))
    for (const record of records) {
      if (record.deleted) byId.delete(record.id)
      else byId.set(record.id, record)
    }
    this.publish(kind, [...byId.values()])
  }

  private publish(kind: Kind, records: readonly SyncRecord[]): void {
    this.cache.set(kind, records)
    for (const listener of this.listeners.get(kind) ?? []) listener()
  }
}

export const GUEST_PROFILE = 'guest'
