import { CircleUser, CloudOff, LogOut, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button, ConfirmModal, Loading, Notice, PageHeader, Section } from '@/components/ui'
import { useAccount, useCollection, type SyncState } from '@/contexts/AccountContext'
import { useToast } from '@/contexts/ToastContext'
import { GUEST_PROFILE } from '@/services/store'
import { errorMessage, plural } from '@/utils'

const syncText = (sync: SyncState): string => {
  if (sync.status === 'syncing') return 'Syncing…'
  if (sync.status === 'synced') {
    const time = `Synced at ${new Date(sync.at).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}`
    return sync.tooLarge ? `${time}. ${plural(sync.tooLarge, 'record')} too large for the cloud, kept on this device.` : time
  }
  if (sync.status === 'error') return sync.message
  return 'Not syncing'
}

export default function ProfilePage() {
  const account = useAccount()
  const { configured, ready, user, store, sync } = account
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const attempts = useCollection('attempts')
  const lines = useCollection('repertoire')
  const notify = useToast()
  const [busy, setBusy] = useState<'in' | 'out' | 'copy' | 'delete' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const signedIn = Boolean(user) && store.profile !== GUEST_PROFILE
  useEffect(() => setError(null), [user])
  if (!ready) return <Loading label="Checking your account" />

  const run = async (kind: NonNullable<typeof busy>, action: () => Promise<void>) => {
    setBusy(kind)
    setError(null)
    try {
      await action()
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <PageHeader title="Profile" />
      <div className="max-w-3xl space-y-8">
        <div className="panel flex flex-wrap items-center gap-4 p-5" data-testid="account">
          {user?.photo ? (
            <img src={user.photo} alt="" referrerPolicy="no-referrer" className="size-12 rounded-full" />
          ) : (
            <span className="grid size-12 place-items-center rounded-full bg-raised text-muted">
              <CircleUser size={24} aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{user ? (user.name ?? 'Signed in') : 'Guest'}</p>
            <p className="truncate text-sm text-muted">{user ? user.email : 'Everything is saved in this browser only.'}</p>
          </div>
          {user ? (
            <Button icon={LogOut} busy={busy === 'out'} onClick={() => run('out', account.signOut)}>
              Sign out
            </Button>
          ) : (
            configured && (
              <Button variant="primary" busy={busy === 'in'} onClick={() => run('in', account.signIn)}>
                Continue with Google
              </Button>
            )
          )}
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        {!configured && (
          <div className="flex gap-3 text-sm text-muted" data-testid="not-configured">
            <CloudOff size={18} aria-hidden className="mt-0.5 shrink-0" />
            <p className="max-w-prose">
              Accounts are not available on this site yet, because it has no Firebase project connected. Every feature works in guest mode. Use the backup in{' '}
              <Link to="/settings" className="text-accent-text underline underline-offset-4">
                Settings
              </Link>{' '}
              to move your data to another device.
            </p>
          </div>
        )}
        {configured && !user && (
          <p className="max-w-prose text-sm text-muted">Sign in to keep your games, reviews, puzzle progress, repertoire and preferences in sync across devices. FoundyChess receives your Google name, email address and picture, and never your password.</p>
        )}

        <Section title="Saved here">
          <dl className="grid grid-cols-2 gap-y-5 border-y border-line py-4 sm:grid-cols-4">
            {(
              [
                ['games', games],
                ['reviews', reviews],
                ['puzzle attempts', attempts],
                ['opening lines', lines],
              ] as const
            ).map(([label, list]) => (
              <div key={label} className="flex flex-col-reverse justify-end">
                <dt className="text-[0.8125rem] text-muted">{label}</dt>
                <dd className="display text-2xl">{list?.length ?? '–'}</dd>
              </div>
            ))}
          </dl>
        </Section>

        {signedIn && (
          <>
            <Section title="Sync">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Button icon={RefreshCw} busy={sync.status === 'syncing'} onClick={() => void account.syncNow()}>
                  Sync now
                </Button>
                <span role="status" className={sync.status === 'error' ? 'text-blunder' : 'text-muted'}>
                  {syncText(sync)}
                </span>
              </div>
            </Section>
            <Section title="Guest data">
              <p className="mb-3 max-w-prose text-sm text-muted">Games and progress from before you signed in stay in the guest profile of this browser. You can copy them into your account.</p>
              <Button
                busy={busy === 'copy'}
                onClick={() =>
                  run('copy', async () => {
                    const count = await account.copyGuestData()
                    notify(count ? `${plural(count, 'record')} copied into your account` : 'There was nothing new to copy')
                  })
                }
              >
                Copy guest data into my account
              </Button>
            </Section>
            <Section title="Delete account data">
              <p className="mb-3 max-w-prose text-sm text-muted">Removes every FoundyChess record of this account from the cloud and from this browser. Copies on your other devices stay until you clear them there.</p>
              <Button variant="danger" icon={Trash2} onClick={() => setConfirm(true)}>
                Delete my data
              </Button>
            </Section>
          </>
        )}
      </div>
      <ConfirmModal
        open={confirm}
        title="Delete all account data?"
        confirmLabel="Delete everything"
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          void run('delete', async () => {
            await account.deleteCloudData()
            notify('Your account data was deleted')
          })
        }}
      >
        This cannot be undone. Export a backup in Settings first if you want to keep your games.
      </ConfirmModal>
    </>
  )
}
