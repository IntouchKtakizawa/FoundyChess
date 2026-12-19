import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountProvider, useAccount } from '@/contexts/AccountContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import { ToastProvider } from '@/contexts/ToastContext'
import ProfilePage from '@/pages/ProfilePage'
import type { AccountGateway, AccountUser } from '@/services/gateway'
import type { Store } from '@/services/store'
import type { RemoteRecord } from '@/services/sync'
import { freshStore, storedGame } from '../helpers'

let uid = 0
function fakeGateway() {
  const anna: AccountUser = { uid: `anna-${(uid += 1)}`, name: 'Anna Tester', email: 'anna@example.com', photo: null }
  let listener: (user: AccountUser | null) => void = () => {}
  const cloud: RemoteRecord[] = []
  const gateway: AccountGateway = {
    onUser(next) {
      listener = next
      queueMicrotask(() => next(null))
      return () => {}
    },
    signIn: vi.fn(async () => listener(anna)),
    signOut: vi.fn(async () => listener(null)),
    remote: () => ({
      pull: async (cursor) => ({ records: cursor < cloud.length ? cloud.slice(cursor) : [], cursor: cloud.length }),
      push: async (records) => void cloud.push(...records),
      deleteAll: async () => void cloud.splice(0),
    }),
  }
  return { gateway, cloud, anna }
}

let current: ReturnType<typeof useAccount>
function Probe() {
  current = useAccount()
  return null
}

function open(loader: (() => Promise<AccountGateway>) | null, guest: Store = freshStore('guest')) {
  render(
    <AccountProvider loader={loader} guest={guest}>
      <SettingsProvider>
        <ToastProvider>
          <MemoryRouter>
            <ProfilePage />
            <Probe />
          </MemoryRouter>
        </ToastProvider>
      </SettingsProvider>
    </AccountProvider>,
  )
  return guest
}

beforeEach(() => localStorage.clear())

describe('accounts', () => {
  it('explains guest mode when no Firebase project is configured', async () => {
    open(null)
    expect(await screen.findByTestId('not-configured')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /google/i })).toBeNull()
  })

  it('signs in, switches to the account data, uploads it, and signs out again', async () => {
    const user = userEvent.setup()
    const { gateway, cloud, anna } = fakeGateway()
    const guest = open(async () => gateway)
    await guest.put('games', storedGame())
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    expect(await screen.findByText('anna@example.com')).toBeInTheDocument()
    expect(current.store.profile).toBe(anna.uid)
    expect(await current.store.load('games')).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Copy guest data into my account' }))
    expect(await screen.findByText('1 record copied into your account')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sync now' }))
    await waitFor(() => expect(cloud.map((entry) => entry.record.id)).toContain('g1'))

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByText('Guest')).toBeInTheDocument()
    expect(current.store).toBe(guest)
    expect(localStorage.getItem('foundychess:account')).toBeNull()
  })

  it('shows why sign-in failed, and stays silent when the window was just closed', async () => {
    const user = userEvent.setup()
    const { gateway } = fakeGateway()
    open(async () => gateway)
    const button = await screen.findByRole('button', { name: 'Continue with Google' })
    vi.mocked(gateway.signIn).mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'auth/popup-closed-by-user' }))
    await user.click(button)
    expect(screen.queryByRole('alert')).toBeNull()
    vi.mocked(gateway.signIn).mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'auth/popup-blocked' }))
    await user.click(button)
    expect(await screen.findByText(/Allow pop-ups/)).toBeInTheDocument()
  })

  it('waits for a running upload before it deletes the cloud data', async () => {
    const user = userEvent.setup()
    const { gateway, cloud } = fakeGateway()
    const remote = gateway.remote('x')
    let release: (() => void) | null = null
    const slow = { ...remote, push: async (records: RemoteRecord[]) => { await new Promise<void>((resolve) => (release = resolve)); await remote.push(records) } }
    gateway.remote = () => slow
    open(async () => gateway)
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await screen.findByText('anna@example.com')
    await act(() => current.store.put('games', storedGame()))
    act(() => {
      void current.syncNow()
    })
    await waitFor(() => expect(release).not.toBeNull())
    await act(async () => {
      const deleted = current.deleteCloudData()
      await new Promise((resolve) => setTimeout(resolve, 50))
      release!()
      await deleted
    })
    expect(cloud).toEqual([])
    expect(await current.store.load('games')).toEqual([])
  })

  it('applies the preferences of the account, even when the guest changed theirs later', async () => {
    const user = userEvent.setup()
    const { gateway, cloud } = fakeGateway()
    cloud.push({ kind: 'meta', record: { id: 'preferences', updatedAt: 1000, value: { theme: 'light' } } as never })
    const guest = freshStore('guest')
    await guest.put('meta', { id: 'preferences', updatedAt: Date.now(), value: { theme: 'dark' } })
    open(async () => gateway, guest)
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'))
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'))
  })

  it('reports a failed sync and keeps the data', async () => {
    const user = userEvent.setup()
    const { gateway } = fakeGateway()
    gateway.remote = () => ({ pull: () => Promise.reject(new Error('The cloud is unavailable')), push: async () => {}, deleteAll: async () => {} })
    open(async () => gateway)
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    expect(await screen.findByText('The cloud is unavailable')).toBeInTheDocument()
    await act(() => current.store.put('games', storedGame()))
    expect(await current.store.pending()).toHaveLength(1)
  })
})
