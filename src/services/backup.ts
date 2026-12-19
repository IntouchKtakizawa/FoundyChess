import { sanitizeRecord } from './records'
import { KINDS, type Collections, type Kind, type Store } from './store'

const FORMAT = 'foundychess-backup'

/** Everything in the profile except deleted records, as readable JSON. */
export async function exportBackup(store: Store): Promise<string> {
  const data: Partial<Record<Kind, readonly unknown[]>> = {}
  for (const kind of KINDS) data[kind] = await store.load(kind)
  return JSON.stringify({ format: FORMAT, version: 1, exportedAt: new Date().toISOString(), data })
}

/** Adds records that are missing or newer than the local copy. Nothing is removed. */
export async function importBackup(store: Store, text: string): Promise<number> {
  let parsed: { format?: unknown; version?: unknown; data?: Record<string, unknown> } | null
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('This file is not a FoundyChess backup.')
  }
  if (parsed?.format !== FORMAT || typeof parsed.data !== 'object' || !parsed.data) throw new Error('This file is not a FoundyChess backup.')
  if (parsed.version !== 1) throw new Error('This backup was made by a newer version of FoundyChess.')
  let count = 0
  for (const kind of KINDS) {
    const list = parsed.data[kind]
    if (!Array.isArray(list)) continue
    const local = new Map((await store.load(kind)).map((record) => [record.id, record.updatedAt]))
    const fresh = list
      .map((item) => sanitizeRecord(kind, item))
      .filter((record): record is Collections[typeof kind] => record !== null && !record.deleted && record.updatedAt > (local.get(record.id) ?? -1))
    await store.put(kind, ...fresh)
    count += fresh.length
  }
  return count
}
