import {
  BookOpen,
  ChartNoAxesCombined,
  CircleUser,
  Dumbbell,
  Ellipsis,
  Import,
  LayoutDashboard,
  Library,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  ScanSearch,
  Settings,
  Swords,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { Modal } from '@/components/ui'
import { useAccount } from '@/contexts/AccountContext'
import type { RoutePath } from '@/routes'
import { cx } from '@/utils'
import { LogoMark, Wordmark } from './Logo'

interface NavItem {
  to: RoutePath
  label: string
  icon: LucideIcon
}

const MAIN: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/play', label: 'Play', icon: Swords },
  { to: '/analysis', label: 'Analysis', icon: ScanSearch },
  { to: '/puzzles', label: 'Puzzles', icon: Puzzle },
  { to: '/openings', label: 'Openings', icon: BookOpen },
  { to: '/training', label: 'Training', icon: Dumbbell },
  { to: '/statistics', label: 'Statistics', icon: ChartNoAxesCombined },
]
const DATA: NavItem[] = [
  { to: '/library', label: 'Game library', icon: Library },
  { to: '/import', label: 'Import games', icon: Import },
]
const PERSONAL: NavItem[] = [
  { to: '/profile', label: 'Profile', icon: CircleUser },
  { to: '/settings', label: 'Settings', icon: Settings },
]
const MOBILE = MAIN.slice(0, 4)
const MORE = [...MAIN.slice(4), ...DATA, ...PERSONAL]
const COLLAPSED_KEY = 'foundychess:sidebar'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === 'collapsed'
  } catch {
    return false
  }
}

function SideLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cx(
          'relative flex h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors',
          collapsed && 'justify-center',
          isActive
            ? 'bg-raised font-semibold text-text before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-full before:bg-accent'
            : 'text-muted hover:bg-raised/60 hover:text-text',
        )
      }
    >
      <item.icon size={18} aria-hidden className="shrink-0" />
      {!collapsed && item.label}
    </NavLink>
  )
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [more, setMore] = useState(false)
  const { pathname } = useLocation()
  const { user, sync } = useAccount()
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)

  useEffect(() => {
    setMore(false)
    // Announces the new page to screen readers without stealing focus on first load.
    if (first.current) first.current = false
    else {
      main.current?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
  }, [pathname])

  const toggle = () =>
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, value ? 'open' : 'collapsed')
      } catch {
        // The choice then lasts for this visit only.
      }
      return !value
    })

  return (
    <div className="lg:flex">
      <a href="#main" className="sr-only z-50 rounded bg-accent px-3 py-2 text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>

      <aside
        className={cx(
          'scroll-thin sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r bg-surface px-2.5 py-4 transition-[width] duration-200 lg:flex',
          collapsed ? 'w-16' : 'w-58',
        )}
      >
        <NavLink to="/" className={cx('mb-5 flex items-center gap-2.5 px-1.5', collapsed && 'justify-center px-0')} aria-label={collapsed ? 'FoundyChess' : undefined}>
          <LogoMark />
          {!collapsed && <Wordmark />}
        </NavLink>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5">
          {MAIN.map((item) => (
            <SideLink key={item.to} item={item} collapsed={collapsed} />
          ))}
          <hr className="mx-2 my-3" />
          {DATA.map((item) => (
            <SideLink key={item.to} item={item} collapsed={collapsed} />
          ))}
          <div className="flex-1" />
          {PERSONAL.map((item) => (
            <SideLink key={item.to} item={item} collapsed={collapsed} />
          ))}
        </nav>
        {!collapsed && (
          <p className="px-3 pt-2 text-[0.75rem] text-faint">
            {user ? { off: 'Not synced', syncing: 'Syncing…', synced: 'Synced', error: 'Sync paused' }[sync.status] : 'Guest, saved on this device'}
          </p>
        )}
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cx('mt-2 flex h-9 items-center gap-3 rounded-md px-3 text-[0.8125rem] text-muted hover:bg-raised hover:text-text', collapsed && 'justify-center')}
        >
          {collapsed ? <PanelLeftOpen size={17} aria-hidden /> : <PanelLeftClose size={17} aria-hidden />}
          {!collapsed && 'Collapse'}
        </button>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-surface px-4 lg:hidden">
          <NavLink to="/" className="flex items-center gap-2.5">
            <LogoMark size={26} />
            <Wordmark />
          </NavLink>
          <NavLink to="/settings" aria-label="Settings" className="flex size-10 items-center justify-center rounded-md text-muted">
            <Settings size={19} aria-hidden />
          </NavLink>
        </header>
        <main id="main" ref={main} tabIndex={-1} className="mx-auto max-w-[86rem] px-4 pt-5 pb-28 outline-none sm:px-6 lg:px-8 lg:pt-7 lg:pb-10">
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {MOBILE.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              cx(
                'relative flex h-15 flex-col items-center justify-center gap-1 text-[0.6875rem]',
                isActive ? 'font-semibold text-text before:absolute before:top-0 before:h-[3px] before:w-8 before:rounded-b before:bg-accent' : 'text-muted',
              )
            }
          >
            <item.icon size={20} aria-hidden />
            {item.label}
          </NavLink>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setMore(true)}
          className={cx('flex h-15 flex-col items-center justify-center gap-1 text-[0.6875rem]', MORE.some((item) => item.to === pathname) ? 'font-semibold text-text' : 'text-muted')}
        >
          <Ellipsis size={20} aria-hidden />
          More
        </button>
      </nav>
      <Modal open={more} title="More" onClose={() => setMore(false)}>
        <nav aria-label="More sections" className="grid grid-cols-2 gap-2">
          {MORE.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMore(false)}
              className={({ isActive }) => cx('flex min-h-12 items-center gap-3 rounded-md border px-3 text-sm', isActive ? 'border-accent font-semibold' : 'border-line')}
            >
              <item.icon size={18} aria-hidden className="text-muted" />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </Modal>
    </div>
  )
}
