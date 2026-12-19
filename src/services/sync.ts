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
  /** Stores one batch completely or not at all. Refuses to replace a newer record. */
  push(records: RemoteRecord[]): Promise<void>
  deleteAll(): Promise<void>
}

const CURSOR = 'cursor'
/** Firestore accepts 1 MiB per document and 10 MiB per request. */
const MAX_RECORD_BYTES = 900_000
const MAX_BATCH_BYTES = 4_000_000
const MAX_BATCH = 50

const encoder = new TextEncoder()

export interface SyncResult {
  pulled: number
  pushed: number
  /** Records too large for the cloud. They stay on this device and in its outbox. */
  tooLarge: number
}

/** One round trip: cloud changes first, so that conflicts are settled before uploading. */
export async function syncOnce(store: Store, remote: RemoteStore): Promise<SyncResult> {
  const pulled = await pullChanges(store, remote)
  try {
    return { pulled, ...(await pushChanges(store, remote)) }
  } catch {
    // Another device may have stored a newer version since the download. Fetching it
    // settles that conflict. Any other problem simply fails again.
    const again = await pullChanges(store, remote)
    return { pulled: pulled + again, ...(await pushChanges(store, remote)) }
  }
}

async function pullChanges(store: Store, remote: RemoteStore): Promise<number> {
  const since = (await store.getSyncValue<number>(CURSOR)) ?? 0
  const { records, cursor } = await remote.pull(since)
  let pulled = 0
  for (const kind of KINDS) {
    pulled += await store.applyRemote(
      kind,
      records.filter((entry) => entry.kind === kind).map((entry) => entry.record),
    )
  }
  await store.setSyncValue(CURSOR, cursor)
  return pulled
}

async function pushChanges(store: Store, remote: RemoteStore): Promise<{ pushed: number; tooLarge: number }> {
  type Pending = Awaited<ReturnType<Store['pending']>>
  let pushed = 0
  let tooLarge = 0
  let batch: Pending = []
  let size = 0
  // Each batch is ticked off as soon as it is stored, so a later failure costs nothing.
  const flush = async () => {
    if (!batch.length) return
    await remote.push(batch.map(({ entry, record }) => ({ kind: entry.kind, record })))
    await store.markPushed(batch)
    pushed += batch.length
    batch = []
    size = 0
  }
  for (const item of await store.pending()) {
    const bytes = encoder.encode(JSON.stringify(item.record)).length
    if (bytes > MAX_RECORD_BYTES) {
      tooLarge += 1
      continue
    }
    if (batch.length === MAX_BATCH || size + bytes > MAX_BATCH_BYTES) await flush()
    batch.push(item)
    size += bytes
  }
  await flush()
  return { pushed, tooLarge }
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
