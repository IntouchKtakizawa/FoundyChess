import { disconnectLichess } from '@/features/imports/lichessAuth'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { loadGateway, type AccountGateway, type AccountUser } from '@/services/gateway'
import { GUEST_PROFILE, Store, type Collections, type Kind } from '@/services/store'
import { copyProfile, syncOnce } from '@/services/sync'
import { errorMessage } from '@/utils'

export type SyncState =
  | { status: 'off' }
  | { status: 'syncing' }
  | { status: 'synced'; at: number; tooLarge: number }
  | { status: 'error'; message: string }

interface AccountValue {
  /** False when this build has no Firebase project, so only guest mode exists. */
  configured: boolean
  ready: boolean
  user: AccountUser | null
  store: Store
  sync: SyncState
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  syncNow: () => Promise<void>
  /** Number of guest games and attempts that could be copied into the account. */
  copyGuestData: () => Promise<number>
  deleteCloudData: () => Promise<void>
}

const AccountContext = createContext<AccountValue | null>(null)
const REMEMBER_KEY = 'foundychess:account'
const guestStore = new Store(GUEST_PROFILE)

const remembered = () => {
  try {
    return localStorage.getItem(REMEMBER_KEY) === '1'
  } catch {
    return false
  }
}

const AUTH_MESSAGES: Record<string, string> = {
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/network-request-failed': 'Google could not be reached. Check your connection and try again.',
  'auth/unauthorized-domain': 'Sign-in is not enabled for this web address yet.',
}

export function AccountProvider({
  children,
  loader = loadGateway,
  guest = guestStore,
}: {
  children: ReactNode
  loader?: (() => Promise<AccountGateway>) | null
  guest?: Store
}) {
  const gateway = useRef<Promise<AccountGateway> | null>(null)
  const [user, setUser] = useState<AccountUser | null>(null)
  const [store, setStore] = useState(guest)
  const [ready, setReady] = useState(() => !loader || !remembered())
  const [sync, setSync] = useState<SyncState>({ status: 'off' })
  const unsubscribe = useRef<(() => void) | null>(null)
  const running = useRef<Promise<void> | null>(null)
  const deleting = useRef(false)

  const connect = useCallback(() => {
    if (!loader) throw new Error('Accounts are not set up for this build.')
    gateway.current ??= loader().then((value) => {
      unsubscribe.current = value.onUser((next) => {
        try {
          if (next) localStorage.setItem(REMEMBER_KEY, '1')
          else localStorage.removeItem(REMEMBER_KEY)
        } catch {
          // Without storage the account is simply not restored on the next visit.
        }
        setUser(next)
        setStore((current) => {
          const profile = next?.uid ?? guest.profile
          if (current.profile === profile) return current
          return next ? new Store(profile) : guest
        })
        setSync({ status: next ? 'syncing' : 'off' })
        setReady(true)
      })
      return value
    })
    gateway.current.catch(() => {
      gateway.current = null
      setReady(true)
    })
    return gateway.current
  }, [guest, loader])

  useEffect(() => {
    if (loader && remembered()) void connect().catch(() => {})
    return () => {
      unsubscribe.current?.()
      unsubscribe.current = null
      gateway.current = null
    }
  }, [connect, loader])

  const uid = user?.uid
  const syncNow = useCallback(async () => {
    if (!uid || store.profile !== uid || !gateway.current) return
    // A change made during an upload must not be skipped, so run once more afterwards.
    while (running.current) await running.current
    if (deleting.current) return
    running.current = (async () => {
      setSync({ status: 'syncing' })
      try {
        const { tooLarge } = await syncOnce(store, (await gateway.current!).remote(uid))
        setSync({ status: 'synced', at: Date.now(), tooLarge })
      } catch (error) {
        setSync({ status: 'error', message: navigator.onLine ? errorMessage(error) : 'You are offline. Changes are saved on this device.' })
      } finally {
        running.current = null
      }
    })()
    await running.current
  }, [store, uid])

  useEffect(() => {
    if (!uid || store.profile !== uid) return
    let timer: number | undefined
    const soon = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void syncNow(), 1500)
    }
    const onVisible = () => document.visibilityState === 'visible' && soon()
    void syncNow()
    const off = store.onLocalWrite(soon)
    window.addEventListener('online', soon)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      off()
      window.removeEventListener('online', soon)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [store, syncNow, uid])

  const value = useMemo<AccountValue>(
    () => ({
      configured: Boolean(loader),
      ready,
      user,
      store,
      sync,
      async signIn() {
        try {
          await (await connect()).signIn()
        } catch (error) {
          const code = (error as { code?: string }).code ?? ''
          if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return
          throw new Error(AUTH_MESSAGES[code] ?? errorMessage(error, 'Sign-in did not finish. Please try again.'))
        }
      },
      async signOut() {
        // The Lichess token belongs to whoever is signing out, not to the next user of this device.
        await disconnectLichess().catch(() => {})
        await syncNow()
        await (await connect()).signOut()
      },
      syncNow,
      copyGuestData: () => copyProfile(guest, store),
      async deleteCloudData() {
        if (!uid) return
        // A running upload would bring records back, so it has to finish first.
        deleting.current = true
        try {
          while (running.current) await running.current
          await (await connect()).remote(uid).deleteAll()
          await store.clear()
        } finally {
          deleting.current = false
        }
      },
    }),
    [connect, guest, loader, ready, store, sync, syncNow, uid, user],
  )

  return <AccountContext value={value}>{children}</AccountContext>
}

export function useAccount(): AccountValue {
  const value = useContext(AccountContext)
  if (!value) throw new Error('useAccount must be used inside AccountProvider')
  return value
}

export const useStore = () => useAccount().store

/** Live view of one collection. Undefined while the first read is running. */
export function useCollection<K extends Kind>(kind: K): readonly Collections[K][] | undefined {
  const store = useStore()
  return useSyncExternalStore(
    useCallback((listener) => store.subscribe(kind, listener), [kind, store]),
    () => store.snapshot(kind),
  )
}
