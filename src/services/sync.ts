import type { SyncRecord } from '@/types'
import { KINDS, type Kind, type Store } from './store'

export interface RemoteRecord {
  kind: Kind
  record: SyncRecord
}

/** What the sync engine needs from a cloud database. Firestore implements it; tests use a fake. */
export interface RemoteStore {
  /** Records stored since `cursor`, plus the cursor to use next time. */
  pull(cursor: number): Promise<{ records: RemoteRecord[]; cursor: number }>
  push(records: RemoteRecord[]): Promise<void>
  deleteAll(): Promise<void>
}

const CURSOR = 'cursor'

/** One round trip: cloud changes first, so that conflicts are settled before uploading. */
export async function syncOnce(store: Store, remote: RemoteStore): Promise<{ pulled: number; pushed: number }> {
  const since = (await store.getSyncValue<number>(CURSOR)) ?? 0
  const { records, cursor } = await remote.pull(since)
  let pulled = 0
  for (const kind of KINDS) {
    pulled += await store.applyRemote(
      kind,
      records.filter((entry) => entry.kind === kind).map((entry) => entry.record),
    )
  }
  const pending = await store.pending()
  if (pending.length) {
    await remote.push(pending.map(({ entry, record }) => ({ kind: entry.kind, record })))
    await store.markPushed(pending)
  }
  await store.setSyncValue(CURSOR, cursor)
  return { pulled, pushed: pending.length }
}

/** Copies guest records into an account. Existing account records win when they are newer. */
export async function copyProfile(from: Store, to: Store): Promise<number> {
  let copied = 0
  for (const kind of KINDS) {
    if (kind === 'meta') continue
    const source = await from.load(kind)
    const target = new Map((await to.load(kind)).map((record) => [record.id, record]))
    const missing = source.filter((record) => (target.get(record.id)?.updatedAt ?? 0) < record.updatedAt)
    await to.put(kind, ...(missing as never[]))
    copied += missing.length
  }
  return copied
}
