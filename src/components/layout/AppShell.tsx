import {
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  CircleUser,
  Dumbbell,
  Home,
  Import,
  Library,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  ScanSearch,
  Settings,
  Swords,
  Target,
  Trophy,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { useAccount } from '@/contexts/AccountContext'
import { cx } from '@/utils'
import { LogoMark, Wordmark } from './Logo'

interface NavItem {
  /** Path, optionally with the one query parameter that tells the page's sections apart. */
  to: string
  label: string
  icon: LucideIcon
}
interface NavGroup {
  id: string
  label: string
  items: NavItem[]
}

/** Every item opens a page that exists. Nothing here is a placeholder. */
const GROUPS: NavGroup[] = [
  {
    id: 'main',
    label: 'Main',
    items: [
      { to: '/', label: 'Home', icon: Home },
      { to: '/library', label: 'Games', icon: Library },
      { to: '/statistics', label: 'Reports', icon: ChartNoAxesCombined },
      { to: '/analysis', label: 'Analysis', icon: ScanSearch },
      { to: '/play', label: 'Play', icon: Swords },
    ],
  },
  {
    id: 'training',
    label: 'Training',
    items: [
      { to: '/training', label: 'Training', icon: Dumbbell },
      { to: '/puzzles', label: 'Puzzles', icon: Puzzle },
      { to: '/training?section=mistakes', label: 'Mistake training', icon: Target },
      { to: '/training?section=openings', label: 'Opening trainer', icon: BookOpen },
      { to: '/training?section=endgames', label: 'Endgame trainer', icon: Trophy },
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    items: [
      { to: '/import', label: 'Import games', icon: Import },
      { to: '/openings', label: 'Opening explorer', icon: BookOpen },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    items: [
      { to: '/profile', label: 'Profile', icon: CircleUser },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]
const ALL = GROUPS.flatMap((group) => group.items)
const COLLAPSED_KEY = 'foundychess:sidebar'
const GROUPS_KEY = 'foundychess:nav-groups'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === 'collapsed'
  } catch {
    return false
  }
}
function readClosedGroups(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(GROUPS_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // The choice then lasts for this visit only.
  }
}

/** The training pages share one path, so the section parameter decides which item is current. */
function isCurrent(item: NavItem, pathname: string, search: string): boolean {
  const [path, query] = item.to.split('?')
  if (pathname !== path) return false
  const section = new URLSearchParams(search).get('section')
  if (path === '/training') return query ? section === new URLSearchParams(query).get('section') : !section
  return true
}

function SideLink({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const { pathname, search } = useLocation()
  const current = isCurrent(item, pathname, search)
  return (
    <NavLink
      to={item.to}
      end
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      aria-current={current ? 'page' : undefined}
      className={cx(
        'relative flex h-9 items-center gap-3 rounded-lg px-3 text-[0.8125rem] transition-colors duration-150',
        collapsed && 'justify-center px-0',
        current ? 'bg-accent-soft font-semibold text-text shadow-[inset_0_0_0_1px_rgb(255_140_50/0.45)]' : 'text-muted hover:bg-raised hover:text-text',
      )}
    >
      {current && <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-accent" />}
      <item.icon size={17} aria-hidden className={cx('shrink-0', current && 'text-accent-text')} />
      {!collapsed && item.label}
    </NavLink>
  )
}

function Groups({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const [closed, setClosed] = useState(readClosedGroups)
  const toggle = (id: string) =>
    setClosed((list) => {
      const next = list.includes(id) ? list.filter((item) => item !== id) : [...list, id]
      remember(GROUPS_KEY, JSON.stringify(next))
      return next
    })
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-3">
      {GROUPS.map((group) => {
        const open = collapsed || !closed.includes(group.id)
        return (
          <div key={group.id}>
            {collapsed ? (
              <hr className="mx-2 mb-2 first:hidden" />
            ) : (
              <button
                type="button"
                aria-expanded={open}
                onClick={() => toggle(group.id)}
                className="mb-1 flex h-7 w-full items-center justify-between rounded-md px-3 text-[0.6875rem] font-semibold tracking-wider text-faint uppercase hover:text-text"
              >
                {group.label}
                <ChevronDown size={14} aria-hidden className={cx('transition-transform duration-150', !open && '-rotate-90')} />
              </button>
            )}
            {open && (
              <div className="flex flex-col gap-0.5">
                {group.items.map((item) => (
                  <SideLink key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
                ))}
              </div>
            )}
          </div>
        )
      })}
    </nav>
  )
}

function AccountFooter({ collapsed }: { collapsed: boolean }) {
  const { user, sync } = useAccount()
  const status = user ? { off: 'Not synced', syncing: 'Syncing…', synced: 'Synced', error: 'Sync paused' }[sync.status] : 'Saved on this device'
  const name = user?.name ?? user?.email ?? 'Guest'
  return (
    <NavLink
      to="/profile"
      title={collapsed ? `${name}, ${status}` : undefined}
      aria-label={collapsed ? `Account: ${name}` : undefined}
      className={cx('mt-3 flex items-center gap-2.5 rounded-lg border bg-surface p-2 hover:bg-raised', collapsed && 'justify-center border-transparent bg-transparent p-1')}
    >
      {user?.photo ? (
        <img src={user.photo} alt="" referrerPolicy="no-referrer" className="size-8 shrink-0 rounded-full" />
      ) : (
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-raised text-[0.8125rem] font-semibold text-accent-text">
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
      {!collapsed && (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[0.8125rem] font-medium">{name}</span>
          <span className="block truncate text-[0.6875rem] text-muted">{status}</span>
        </span>
      )}
    </NavLink>
  )
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [drawer, setDrawer] = useState(false)
  const { pathname, search } = useLocation()
  const main = useRef<HTMLElement>(null)
  const drawerRef = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  const here = ALL.find((item) => isCurrent(item, pathname, search))

  useEffect(() => {
    setDrawer(false)
    // Announces the new page to screen readers without stealing focus on first load.
    if (first.current) first.current = false
    else {
      main.current?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
  }, [pathname])

  useEffect(() => {
    if (!drawer) return
    const close = (event: KeyboardEvent) => event.key === 'Escape' && setDrawer(false)
    window.addEventListener('keydown', close)
    drawerRef.current?.querySelector<HTMLElement>('a, button')?.focus()
    return () => window.removeEventListener('keydown', close)
  }, [drawer])

  const toggle = () =>
    setCollapsed((value) => {
      remember(COLLAPSED_KEY, value ? 'open' : 'collapsed')
      return !value
    })

  return (
    <div className="lg:flex">
      <a href="#main" className="sr-only z-50 rounded bg-accent px-3 py-2 text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>

      <aside
        className={cx(
          'scroll-thin sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r bg-sidebar px-2.5 py-4 transition-[width] duration-200 lg:flex',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <NavLink to="/" className={cx('mb-4 flex items-center gap-2.5 px-1.5', collapsed && 'justify-center px-0')} aria-label={collapsed ? 'FoundyChess' : undefined}>
          <LogoMark />
          {!collapsed && <Wordmark />}
        </NavLink>
        <Groups collapsed={collapsed} />
        <AccountFooter collapsed={collapsed} />
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cx('mt-2 flex h-9 items-center gap-3 rounded-lg px-3 text-[0.8125rem] text-muted transition-colors hover:bg-raised hover:text-text', collapsed && 'justify-center px-0')}
        >
          {collapsed ? <PanelLeftOpen size={17} aria-hidden /> : <PanelLeftClose size={17} aria-hidden />}
          {!collapsed && 'Collapse'}
        </button>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-sidebar px-3 lg:hidden">
          <button
            type="button"
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
            className="flex size-10 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-text"
          >
            <Menu size={20} aria-hidden />
          </button>
          <NavLink to="/" className="flex items-center gap-2.5">
            <LogoMark size={26} />
            <span className="display text-base">FoundyChess</span>
          </NavLink>
          <span className="w-10 text-right text-[0.6875rem] text-faint" aria-hidden>
            {here?.label.split(' ')[0]}
          </span>
        </header>
        <main id="main" ref={main} tabIndex={-1} className="page-in mx-auto max-w-[90rem] px-4 pt-5 pb-10 outline-none sm:px-6 lg:px-8 lg:pt-7" key={pathname}>
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" tabIndex={-1} onClick={() => setDrawer(false)} className="absolute inset-0 bg-black/60" />
          <div ref={drawerRef} role="dialog" aria-modal="true" aria-label="Menu" className="page-in scroll-thin absolute inset-y-0 left-0 flex w-[min(19rem,85vw)] flex-col overflow-y-auto border-r bg-sidebar px-2.5 py-4">
            <div className="mb-4 flex items-center justify-between px-1.5">
              <NavLink to="/" className="flex items-center gap-2.5">
                <LogoMark />
                <Wordmark />
              </NavLink>
              <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-text">
                <X size={18} aria-hidden />
              </button>
            </div>
            <Groups collapsed={false} onNavigate={() => setDrawer(false)} />
            <AccountFooter collapsed={false} />
          </div>
        </div>
      )}
    </div>
  )
}
