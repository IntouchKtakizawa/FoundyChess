import { initializeApp, type FirebaseOptions } from 'firebase/app'
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import {
  collection,
  doc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  Timestamp,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore/lite'
import type { AccountGateway } from './gateway'
import { sanitizeRecord } from './records'
import { KINDS, type Kind } from './store'
import type { RemoteRecord, RemoteStore } from './sync'

const PAGE = 200
/** Records written by another device moments ago can carry an earlier server time. */
const OVERLAP_MS = 10_000

export function decodeRecord(data: Record<string, unknown>): RemoteRecord | null {
  if (!KINDS.includes(data.kind as Kind) || typeof data.payload !== 'string') return null
  try {
    const kind = data.kind as Kind
    const record = sanitizeRecord(kind, JSON.parse(data.payload))
    return record && { kind, record }
  } catch {
    return null
  }
}

export function encodeRecord({ kind, record }: RemoteRecord) {
  return {
    kind,
    recordId: record.id,
    updatedAt: record.updatedAt,
    deleted: record.deleted === true,
    payload: JSON.stringify(record),
  }
}

export function documentId({ kind, record }: RemoteRecord): string {
  return `${kind}_${record.id.replace(/[^\w-]/g, '_')}`
}

export function createFirebaseGateway(config: FirebaseOptions): AccountGateway {
  const app = initializeApp(config)
  const auth = getAuth(app)
  const db = getFirestore(app)

  return {
    onUser: (listener) =>
      onAuthStateChanged(auth, (user) =>
        listener(user ? { uid: user.uid, name: user.displayName, email: user.email, photo: user.photoURL } : null),
      ),
    async signIn() {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(auth, provider)
    },
    signOut: () => signOut(auth),
    remote(uid): RemoteStore {
      const records = collection(db, 'users', uid, 'records')
      return {
        async pull(cursor) {
          const found: RemoteRecord[] = []
          let newest = cursor
          let last: QueryDocumentSnapshot | undefined
          for (;;) {
            const page = await getDocs(
              query(
                records,
                where('syncedAt', '>', Timestamp.fromMillis(Math.max(0, cursor - OVERLAP_MS))),
                orderBy('syncedAt'),
                ...(last ? [startAfter(last)] : []),
                limit(PAGE),
              ),
            )
            for (const item of page.docs) {
              const data = item.data()
              const decoded = decodeRecord(data)
              if (decoded) found.push(decoded)
              if (data.syncedAt instanceof Timestamp) newest = Math.max(newest, data.syncedAt.toMillis())
            }
            last = page.docs.at(-1)
            if (page.size < PAGE) return { records: found, cursor: newest }
          }
        },
        async push(batchRecords) {
          // Reviews are the largest records, so batches stay well below the 10 MB request limit.
          for (let i = 0; i < batchRecords.length; i += 50) {
            const batch = writeBatch(db)
            for (const entry of batchRecords.slice(i, i + 50)) {
              batch.set(doc(records, documentId(entry)), { ...encodeRecord(entry), syncedAt: serverTimestamp() })
            }
            await batch.commit()
          }
        },
        async deleteAll() {
          for (;;) {
            const page = await getDocs(query(records, limit(PAGE)))
            if (page.empty) return
            const batch = writeBatch(db)
            for (const item of page.docs) batch.delete(item.ref)
            await batch.commit()
          }
        },
      }
    },
  }
}
