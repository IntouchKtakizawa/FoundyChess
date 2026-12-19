import { describe, expect, it, vi } from 'vitest'
import { exportBackup, importBackup } from '@/services/backup'
import { decodeRecord, documentId, encodeRecord } from '@/services/firebase'
import { sanitizeRecord } from '@/services/records'
import { Store } from '@/services/store'
import { copyProfile, syncOnce, type RemoteRecord, type RemoteStore } from '@/services/sync'
import { attempt, freshStore, reviewedMove, storedGame, storedReview } from '../helpers'

/** Behaves like the Firestore collection: one document per record, ordered by server time. */
function cloud() {
  const docs = new Map<string, { entry: RemoteRecord; at: number }>()
  let clock = 0
  let failing = false
  const remote: RemoteStore = {
    async pull(cursor) {
      if (failing) throw new Error('offline')
      const fresh = [...docs.values()].filter((item) => item.at > cursor)
      return { records: fresh.map((item) => decodeRecord(encodeRecord(item.entry))!), cursor: Math.max(cursor, ...fresh.map((item) => item.at)) }
    },
    async push(records) {
      if (failing) throw new Error('offline')
      for (const entry of records) docs.set(documentId(entry), { entry, at: (clock += 1) })
    },
    async deleteAll() {
      docs.clear()
    },
  }
  return { remote, docs, fail: (value: boolean) => (failing = value) }
}

describe('local store', () => {
  it('keeps profiles apart', async () => {
    const anna = freshStore('anna')
    const ben = freshStore('ben')
    await anna.put('games', storedGame())
    expect(await anna.load('games')).toHaveLength(1)
    expect(await ben.load('games')).toHaveLength(0)
  })

  it('tells subscribers about changes and hides deleted records', async () => {
    const store = freshStore()
    let calls = 0
    const stop = store.subscribe('games', () => (calls += 1))
    await store.put('games', storedGame())
    await store.remove('games', 'g1')
    expect(store.snapshot('games')).toEqual([])
    expect(calls).toBeGreaterThanOrEqual(2)
    stop()
    expect((await store.pending()).map((item) => item.record.deleted)).toEqual([true])
  })
})

describe('sync between two devices', () => {
  it('carries new, changed and deleted records across', async () => {
    const { remote } = cloud()
    const laptop = freshStore()
    const phone = freshStore()
    await laptop.put('games', storedGame(), storedGame({ id: 'g2' }))
    await syncOnce(laptop, remote)
    await syncOnce(phone, remote)
    expect(await phone.load('games')).toHaveLength(2)

    await phone.put('games', storedGame({ userSide: 'b', updatedAt: 2000 }))
    await phone.remove('games', 'g2')
    await syncOnce(phone, remote)
    await syncOnce(laptop, remote)
    expect(await laptop.load('games')).toEqual([storedGame({ userSide: 'b', updatedAt: 2000 })])
  })

  it('lets the newest edit win, whichever device syncs first', async () => {
    for (const order of ['older first', 'newer first']) {
      const { remote } = cloud()
      const older = freshStore()
      const newer = freshStore()
      await older.put('games', storedGame({ white: 'Old', updatedAt: 5000 }))
      await newer.put('games', storedGame({ white: 'New', updatedAt: 6000 }))
      const [first, second] = order === 'older first' ? [older, newer] : [newer, older]
      await syncOnce(first, remote)
      await syncOnce(second, remote)
      await syncOnce(first, remote)
      for (const store of [older, newer]) expect((await store.load('games'))[0]!.white, order).toBe('New')
    }
  })

  it('keeps changes made offline and sends them later', async () => {
    const { remote, docs, fail } = cloud()
    const store = freshStore()
    fail(true)
    await store.put('attempts', attempt())
    await expect(syncOnce(store, remote)).rejects.toThrow('offline')
    expect(await store.pending()).toHaveLength(1)
    fail(false)
    expect(await syncOnce(store, remote)).toEqual({ pulled: 0, pushed: 1, tooLarge: 0 })
    expect(docs.size).toBe(1)
    expect((await syncOnce(store, remote)).pushed).toBe(0)
  })

  it('uploads again when a record changed during the upload', async () => {
    const { remote } = cloud()
    const store = freshStore()
    await store.put('games', storedGame())
    const push = remote.push
    remote.push = async (records) => {
      await push(records)
      await store.put('games', storedGame({ white: 'Changed', updatedAt: 9000 }))
      remote.push = push
    }
    await syncOnce(store, remote)
    expect((await syncOnce(store, remote)).pushed).toBe(1)
  })
})

describe('sync after a conflict', () => {
  /** Adds what firestore.rules enforce: an older version never replaces a newer one. */
  function strictCloud() {
    const base = cloud()
    const push = base.remote.push
    base.remote.push = async (records) => {
      for (const entry of records) if ((base.docs.get(documentId(entry))?.entry.record.updatedAt ?? 0) > entry.record.updatedAt) throw new Error('permission-denied')
      await push(records)
    }
    // The real query looks back a little, so recent documents arrive again.
    const pull = base.remote.pull
    base.remote.pull = async (cursor) => ({ ...(await pull(Math.max(0, cursor - 10))), cursor: (await pull(cursor)).cursor })
    return base
  }

  it('keeps a restored game that was deleted before', async () => {
    const { remote } = strictCloud()
    const store = freshStore()
    await store.put('games', storedGame())
    const file = await exportBackup(store)
    await store.remove('games', 'g1')
    await syncOnce(store, remote)
    expect(await importBackup(store, file)).toBe(1)
    await syncOnce(store, remote)
    await syncOnce(store, remote)
    expect(await store.load('games')).toHaveLength(1)
    const other = freshStore()
    await syncOnce(other, remote)
    expect(await other.load('games')).toHaveLength(1)
  })

  it('keeps a deletion even when the game came from a device with a fast clock', async () => {
    const { remote } = strictCloud()
    const fast = freshStore()
    const store = freshStore()
    await fast.put('games', storedGame({ updatedAt: Date.now() + 300_000 }))
    await syncOnce(fast, remote)
    await syncOnce(store, remote)
    await store.remove('games', 'g1')
    await syncOnce(store, remote)
    await syncOnce(store, remote)
    await syncOnce(fast, remote)
    expect(await store.load('games')).toEqual([])
    expect(await fast.load('games')).toEqual([])
  })

  it('never replaces a newer edit that arrived between download and upload', async () => {
    const { remote } = strictCloud()
    const late = freshStore()
    const other = freshStore()
    await late.put('games', storedGame({ white: 'Old', updatedAt: 5000 }))
    await other.put('games', storedGame({ white: 'New', updatedAt: 6000 }))
    const push = remote.push
    remote.push = async (records) => {
      remote.push = push
      await syncOnce(other, remote)
      await push(records)
    }
    await syncOnce(late, remote)
    await syncOnce(other, remote)
    for (const store of [late, other]) expect((await store.load('games'))[0]!.white).toBe('New')
    expect(await late.pending()).toEqual([])
  })

  it('uploads everything else when one record is too large', async () => {
    const { remote, docs } = strictCloud()
    const store = freshStore()
    // Counted in bytes: these characters take three each.
    await store.put('games', storedGame({ id: 'big', pgn: '将'.repeat(400_000) }), ...Array.from({ length: 120 }, (_, index) => storedGame({ id: `s${index}` })))
    expect(await syncOnce(store, remote)).toMatchObject({ pushed: 120, tooLarge: 1 })
    expect(docs.size).toBe(120)
    expect((await store.pending()).map((item) => item.record.id)).toEqual(['big'])
  })

  it('does not repeat batches that were stored before a failure', async () => {
    const { remote } = strictCloud()
    const store = freshStore()
    await store.put('games', ...Array.from({ length: 120 }, (_, index) => storedGame({ id: `s${index}` })))
    const push = remote.push
    let calls = 0
    remote.push = async (records) => {
      calls += 1
      if (calls > 1) throw new Error('offline')
      await push(records)
    }
    await expect(syncOnce(store, remote)).rejects.toThrow('offline')
    expect(await store.pending()).toHaveLength(70)
  })
})

describe('two tabs', () => {
  it('see each other’s changes', async () => {
    const one = new Store('shared-tabs')
    const two = new Store('shared-tabs')
    await Promise.all([one.load('games'), two.load('games')])
    await one.put('games', storedGame())
    await vi.waitFor(() => expect(two.snapshot('games')).toHaveLength(1))
    await two.clear()
    await vi.waitFor(() => expect(one.snapshot('games')).toEqual([]))
    await Promise.all([one.close(), two.close()])
  })
})

describe('guest data', () => {
  it('is copied once, and never over newer account records', async () => {
    const guest = freshStore()
    const account = freshStore()
    await guest.put('games', storedGame({ updatedAt: 1000 }), storedGame({ id: 'g2' }))
    await account.put('games', storedGame({ white: 'Account', updatedAt: 5000 }))
    expect(await copyProfile(guest, account)).toBe(1)
    expect(await copyProfile(guest, account)).toBe(0)
    expect((await account.load('games')).find((game) => game.id === 'g1')!.white).toBe('Account')
    expect(await guest.load('games')).toHaveLength(2)
  })
})

describe('records from outside', () => {
  it('drops damaged records and unsafe links', () => {
    expect(sanitizeRecord('games', { ...storedGame(), url: 'https://lichess.org/x' })).toHaveProperty('url')
    expect(sanitizeRecord('games', { ...storedGame(), url: 'javascript:alert(1)' })).not.toHaveProperty('url')
    expect(sanitizeRecord('games', { ...storedGame(), pgn: undefined })).toBeNull()
    expect(sanitizeRecord('games', { ...storedGame(), updatedAt: 'now' })).toBeNull()
    expect(sanitizeRecord('reviews', storedReview({ moves: [reviewedMove()] }))).not.toBeNull()
    expect(sanitizeRecord('reviews', storedReview({ moves: [{ ...reviewedMove(), bestLine: null as never }] }))).toBeNull()
    expect(decodeRecord({ kind: 'games', payload: '{broken' })).toBeNull()
    expect(decodeRecord({ kind: 'admin', payload: '{}' })).toBeNull()
  })

  it('restores a backup completely and only adds what is newer', async () => {
    const from = freshStore()
    await from.put('games', storedGame())
    await from.put('reviews', storedReview({ moves: [reviewedMove()] }))
    await from.put('attempts', attempt())
    const file = await exportBackup(from)
    const to = freshStore()
    expect(await importBackup(to, file)).toBe(3)
    expect(await to.load('reviews')).toEqual(await from.load('reviews'))
    expect(await importBackup(to, file)).toBe(0)
    await to.put('games', storedGame({ white: 'Newer', updatedAt: 9000 }))
    expect(await importBackup(to, file)).toBe(0)
    await expect(importBackup(to, 'hello')).rejects.toThrow('not a FoundyChess backup')
    await expect(importBackup(to, '{"format":"other"}')).rejects.toThrow('not a FoundyChess backup')
    await expect(importBackup(to, '{"format":"foundychess-backup","version":9,"data":{}}')).rejects.toThrow('newer version')
  })
})
