import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, where } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { documentId, encodeRecord } from '@/services/firebase'

let env: RulesTestEnvironment
const entry = { kind: 'games' as const, record: { id: 'lichess-787zsVup', updatedAt: 1_700_000_000_000, pgn: '1. e4 *' } }
const valid = () => ({ ...encodeRecord(entry), syncedAt: serverTimestamp() })
const path = (uid: string) => `users/${uid}/records/${documentId(entry)}`
const as = (uid: string) => env.authenticatedContext(uid).firestore()

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-foundychess', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
beforeEach(() => env.clearFirestore())
afterAll(() => env.cleanup())

describe('firestore rules', () => {
  it('lets an owner write, read, query and delete what the app really sends', async () => {
    const db = as('anna')
    await assertSucceeds(setDoc(doc(db, path('anna')), valid()))
    await assertSucceeds(getDoc(doc(db, path('anna'))))
    await assertSucceeds(getDocs(query(collection(db, 'users/anna/records'), where('syncedAt', '>', Timestamp.fromMillis(0)))))
    await assertSucceeds(setDoc(doc(db, path('anna')), { ...valid(), deleted: true }))
    await assertSucceeds(deleteDoc(doc(db, path('anna'))))
  })

  it('keeps other accounts and visitors out', async () => {
    await assertSucceeds(setDoc(doc(as('anna'), path('anna')), valid()))
    for (const db of [as('ben'), env.unauthenticatedContext().firestore()]) {
      await assertFails(getDoc(doc(db, path('anna'))))
      await assertFails(getDocs(collection(db, 'users/anna/records')))
      await assertFails(setDoc(doc(db, path('anna')), valid()))
      await assertFails(deleteDoc(doc(db, path('anna'))))
    }
  })

  it('rejects records that the app could not have written', async () => {
    const db = as('anna')
    const write = (change: Record<string, unknown>) => setDoc(doc(db, path('anna')), { ...valid(), ...change })
    await assertFails(write({ kind: 'admin' }))
    await assertFails(write({ kind: 'reviews' }))
    await assertFails(write({ extra: true }))
    await assertFails(write({ updatedAt: 'today' }))
    await assertFails(write({ payload: 'x'.repeat(900_001) }))
    await assertFails(write({ syncedAt: Timestamp.fromMillis(1) }))
    await assertFails(setDoc(doc(db, path('anna')), { kind: 'games' }))
  })

  it('refuses to replace a record with an older version', async () => {
    const target = doc(as('anna'), path('anna'))
    const version = (updatedAt: number) => ({ ...encodeRecord({ ...entry, record: { ...entry.record, updatedAt } }), syncedAt: serverTimestamp() })
    await assertSucceeds(setDoc(target, version(2000)))
    await assertFails(setDoc(target, version(1999)))
    await assertSucceeds(setDoc(target, version(2000)))
    await assertSucceeds(setDoc(target, version(2001)))
  })

  it('closes every path outside the record collection', async () => {
    const db = as('anna')
    await assertFails(setDoc(doc(db, 'users/anna'), { admin: true }))
    await assertFails(setDoc(doc(db, 'public/anything'), { a: 1 }))
    await assertFails(getDocs(collection(db, 'users')))
  })
})
