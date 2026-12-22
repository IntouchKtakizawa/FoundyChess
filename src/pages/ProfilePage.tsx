import { BookOpen, CloudOff, HardDrive, Library, LogOut, Puzzle, RefreshCw, ScanSearch, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { TOUCH } from '@/components/layout/touch'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, Button, buttonClass, Card, ConfirmModal, Loading, Notice, PageHeader } from '@/components/ui'
import { useAccount, useCollection, type SyncState } from '@/contexts/AccountContext'
import { useToast } from '@/contexts/ToastContext'
import { GUEST_PROFILE } from '@/services/store'
import type { LucideIcon } from 'lucide-react'
import { cx, errorMessage, plural } from '@/utils'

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

  const tiles: { label: string; list: readonly unknown[] | undefined; to: string; icon: LucideIcon }[] = [
    { label: 'games', list: games, to: '/library', icon: Library },
    { label: 'reviews', list: reviews, to: '/analysis', icon: ScanSearch },
    { label: 'puzzle attempts', list: attempts, to: '/puzzles', icon: Puzzle },
    { label: 'opening lines', list: lines, to: '/openings', icon: BookOpen },
  ]
  const name = user ? (user.name ?? 'Signed in') : 'Guest'

  return (
    <>
      <PageHeader title="Profile" />
      <div className="max-w-4xl space-y-5">
        <div className="panel p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-4" data-testid="account">
            {user?.photo ? <img src={user.photo} alt="" referrerPolicy="no-referrer" className="size-14 rounded-full" /> : <Avatar name={name} size={56} />}
            <div className="min-w-0 flex-1 basis-56">
              <p className="display truncate text-lg">{name}</p>
              <p className="truncate text-muted">{user ? user.email : 'Everything is saved in this browser only.'}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone={signedIn ? 'pos' : 'accent'} icon={signedIn ? RefreshCw : HardDrive}>
                  {signedIn ? 'Synced with your account' : 'Stored on this device'}
                </Badge>
              </div>
            </div>
            <div className={TOUCH}>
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
          </div>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        {!configured && (
          <div className="panel flex gap-3 p-4 text-sm text-muted" data-testid="not-configured">
            <CloudOff size={18} aria-hidden className="mt-0.5 shrink-0" />
            <p className="max-w-prose">
              Accounts are not available on this site yet, because it has no Firebase project connected. Every feature works in guest mode. Use the backup in{' '}
              <Link to="/settings#data" className="text-accent-text underline underline-offset-4">
                Settings
              </Link>{' '}
              to move your data to another device.
            </p>
          </div>
        )}
        {configured && !user && (
          <p className="max-w-prose text-sm text-muted">Sign in to keep your games, reviews, puzzle progress, repertoire and preferences in sync across devices. FoundyChess receives your Google name, email address and picture, and never your password.</p>
        )}

        <section aria-labelledby="saved-here">
          <h2 id="saved-here" className="eyebrow mb-3">Saved here</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {tiles.map((tile) => (
              <li key={tile.label}>
                <Link to={tile.to} className="panel card-link flex h-full flex-col gap-2 p-4">
                  <tile.icon size={18} aria-hidden className="text-muted" />
                  <span className="stat-num block text-[1.5rem] leading-none">{tile.list?.length ?? '–'}</span>
                  <span className="text-[0.8125rem] text-muted">{tile.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="panel flex flex-wrap items-center gap-4 p-4 sm:p-5">
          <div className="min-w-0 flex-1 basis-60">
            <h2 className="display text-[1.0625rem]">Keep a copy of your data</h2>
            <p className="mt-0.5 text-sm text-muted">Your games, reviews and progress live in this browser. A backup file lets you restore them here or on another device.</p>
          </div>
          <div className={TOUCH}>
            <Link to="/settings#data" className={buttonClass('secondary')}>
              Open backup settings
            </Link>
          </div>
        </div>

        {signedIn && (
          <div className={cx('grid gap-4 md:grid-cols-2', TOUCH)}>
            <Card title="Sync" className="md:col-span-2">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Button icon={RefreshCw} busy={sync.status === 'syncing'} onClick={() => void account.syncNow()}>
                  Sync now
                </Button>
                <span role="status" className={sync.status === 'error' ? 'text-blunder' : 'text-muted'}>
                  {syncText(sync)}
                </span>
              </div>
            </Card>
            <Card title="Guest data">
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
            </Card>
            <Card title="Delete account data">
              <p className="mb-3 max-w-prose text-sm text-muted">Removes every FoundyChess record of this account from the cloud and from this browser. Copies on your other devices stay until you clear them there.</p>
              <Button variant="danger" icon={Trash2} onClick={() => setConfirm(true)}>
                Delete my data
              </Button>
            </Card>
          </div>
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
