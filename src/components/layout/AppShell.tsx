import {
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  CircleUser,
  ListTree,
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
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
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
      { to: '/openings', label: 'Opening explorer', icon: ListTree },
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
        'flex min-h-9 items-center gap-2.5 rounded-md px-2.5 text-[0.8667rem] leading-tight transition-colors max-lg:min-h-[44px] pointer-coarse:min-h-[44px]',
        collapsed && 'justify-center px-0',
        current ? 'bg-raised font-semibold text-text' : 'text-muted hover:bg-raised/60 hover:text-text',
      )}
    >
      <item.icon size={17} strokeWidth={2} aria-hidden className={cx('shrink-0', current && 'text-accent-text')} />
      {!collapsed && item.label}
    </NavLink>
  )
}

function Groups({ collapsed, onNavigate, columns }: { collapsed: boolean; onNavigate?: () => void; columns?: boolean }) {
  const [closed, setClosed] = useState(readClosedGroups)
  const toggle = (id: string) =>
    setClosed((list) => {
      const next = list.includes(id) ? list.filter((item) => item !== id) : [...list, id]
      remember(GROUPS_KEY, JSON.stringify(next))
      return next
    })
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-4">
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
                className="eyebrow mb-0.5 flex min-h-7 w-full items-center justify-between rounded-md px-2.5 hover:text-text max-lg:min-h-[44px] pointer-coarse:min-h-[44px]"
              >
                {group.label}
                <ChevronDown size={14} aria-hidden className={cx('transition-transform duration-150', !open && '-rotate-90')} />
              </button>
            )}
            {open && (
              <div className={columns ? 'grid grid-cols-2 gap-0.5' : 'flex flex-col gap-0.5'}>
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

function AccountFooter({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { user, sync } = useAccount()
  const status = user ? { off: 'Not synced', syncing: 'Syncing…', synced: 'Synced', error: 'Sync paused' }[sync.status] : 'Saved on this device'
  const name = user?.name ?? user?.email ?? 'Guest'
  return (
    <NavLink
      to="/profile"
      onClick={onNavigate}
      title={collapsed ? `${name}, ${status}` : undefined}
      aria-label={collapsed ? `Account: ${name}` : undefined}
      className={cx('mt-3 flex min-h-[44px] items-center gap-2.5 border-t border-line pt-3 pb-1', collapsed && 'justify-center')}
    >
      {user?.photo ? (
        <img src={user.photo} alt="" referrerPolicy="no-referrer" className="size-8 shrink-0 rounded-full" />
      ) : (
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line-strong bg-raised text-[0.8125rem] font-semibold">
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
      {!collapsed && (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[0.8125rem] font-semibold">{name}</span>
          <span className="flex items-center gap-1.5 truncate text-[0.6875rem] text-muted">
            <span aria-hidden className={cx('size-1.5 rounded-full', user ? 'bg-pos' : 'bg-faint')} />
            {status}
          </span>
        </span>
      )}
    </NavLink>
  )
}

/** Phone navigation: the places people go most, and the full menu. */
const TABS: NavItem[] = [GROUPS[0]!.items[0]!, GROUPS[0]!.items[1]!, GROUPS[0]!.items[3]!, GROUPS[1]!.items[0]!]
const TAB = 'flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium transition-colors'
function TabBar({ onMenu, menuOpen }: { onMenu: () => void; menuOpen: boolean }) {
  const { pathname, search } = useLocation()
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-sidebar pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:hidden">
      {TABS.map((item) => {
        const current = isCurrent(item, pathname, search)
        return (
          <NavLink key={item.to} to={item.to} end aria-current={current ? 'page' : undefined} className={cx(TAB, current ? 'text-text' : 'text-muted')}>
            <item.icon size={20} aria-hidden strokeWidth={current ? 2.3 : 1.9} className={current ? 'text-accent-text' : undefined} />
            {item.label === 'Training' ? 'Train' : item.label}
          </NavLink>
        )
      })}
      <button type="button" onClick={onMenu} aria-haspopup="dialog" aria-expanded={menuOpen} className={cx(TAB, 'text-muted')}>
        <Menu size={20} aria-hidden strokeWidth={1.9} />
        More
      </button>
    </nav>
  )
}

/** Width at which the sidebar replaces the phone navigation. Matches the lg breakpoint. */
const DESKTOP = '(min-width: 1024px)'

/**
 * The full menu as a bottom sheet. A native modal dialog keeps focus inside, closes on Escape,
 * returns focus to the button that opened it and keeps page shortcuts from firing behind it.
 */
function MenuSheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
    return () => {
      if (typeof dialog.close === 'function') dialog.close()
    }
  }, [])
  // Widening the window hides the sheet, which must not leave the page behind it blocked.
  useEffect(() => {
    const media = window.matchMedia?.(DESKTOP)
    const change = () => media?.matches && onClose()
    media?.addEventListener('change', change)
    return () => media?.removeEventListener('change', change)
  }, [onClose])
  return (
    <dialog
      ref={ref}
      aria-label="Menu"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="animate-rise mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-lg rounded-t-xl border border-b-0 border-line-strong bg-sidebar p-0 text-text shadow-(--shadow) lg:hidden"
    >
      <div className="scroll-thin max-h-[85dvh] overflow-y-auto overscroll-contain px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-sidebar py-2 pl-2.5">
          <h2 className="display text-base">Menu</h2>
          <button type="button" aria-label="Close menu" onClick={onClose} className="flex size-[44px] items-center justify-center rounded-md text-muted hover:bg-raised hover:text-text">
            <X size={20} aria-hidden />
          </button>
        </div>
        <Groups collapsed={false} columns onNavigate={onClose} />
        <AccountFooter collapsed={false} onNavigate={onClose} />
      </div>
    </dialog>
  )
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [drawer, setDrawer] = useState(false)
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  const closeDrawer = useCallback(() => setDrawer(false), [])
  const { hash } = useLocation()

  const anchor = useRef(hash)
  anchor.current = hash
  useEffect(() => {
    setDrawer(false)
    // Announces the new page to screen readers without stealing focus on first load.
    if (first.current) first.current = false
    else {
      main.current?.focus({ preventScroll: true })
      // A link to a part of the page scrolls itself, once the page is there.
      if (!anchor.current) window.scrollTo(0, 0)
    }
  }, [pathname])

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
          'scroll-thin sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r border-line bg-sidebar px-2.5 py-3 transition-[width] duration-200 lg:flex',
          collapsed ? 'w-16' : 'w-56',
        )}
      >
        <NavLink to="/" className={cx('mb-3 flex min-h-10 items-center gap-2.5 px-1.5', collapsed && 'justify-center px-0')} aria-label={collapsed ? 'FoundyChess' : undefined}>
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
          className={cx('mt-1 flex min-h-9 items-center gap-2.5 rounded-md px-2.5 text-[0.8125rem] text-muted transition-colors hover:bg-raised hover:text-text pointer-coarse:min-h-[44px]', collapsed && 'justify-center px-0')}
        >
          {collapsed ? <PanelLeftOpen size={17} aria-hidden /> : <PanelLeftClose size={17} aria-hidden />}
          {!collapsed && 'Collapse'}
        </button>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-2 border-b border-line bg-sidebar pt-[env(safe-area-inset-top)] pr-[max(0.5rem,env(safe-area-inset-right))] pl-[max(0.5rem,env(safe-area-inset-left))] lg:hidden">
          <button
            type="button"
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
            className="flex size-[44px] shrink-0 items-center justify-center rounded-md text-muted hover:bg-raised hover:text-text"
          >
            <Menu size={20} aria-hidden />
          </button>
          <NavLink to="/" className="flex min-h-[44px] min-w-0 items-center gap-2">
            <LogoMark size={24} />
            <span className="display truncate text-base">FoundyChess</span>
          </NavLink>
          <NavLink to="/settings" aria-label="Settings" className="flex size-[44px] shrink-0 items-center justify-center rounded-md text-muted hover:bg-raised hover:text-text">
            <Settings size={20} aria-hidden />
          </NavLink>
        </header>
        <main id="main" ref={main} tabIndex={-1} className="page-in mx-auto max-w-[90rem] pt-5 pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] outline-none sm:pr-[max(1.5rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] lg:px-8 lg:pt-8 lg:pb-12" key={pathname}>
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      <TabBar onMenu={() => setDrawer(true)} menuOpen={drawer} />

      {drawer && <MenuSheet onClose={closeDrawer} />}
    </div>
  )
}
