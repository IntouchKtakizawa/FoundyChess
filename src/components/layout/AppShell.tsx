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
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { useAccount } from '@/contexts/AccountContext'
import { cx } from '@/utils'
import { hueStyle, IconTile, type Hue } from '@/components/ui'
import { LogoMark, Wordmark } from './Logo'

interface NavItem {
  /** Path, optionally with the one query parameter that tells the page's sections apart. */
  to: string
  label: string
  icon: LucideIcon
  hue: Hue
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
      { to: '/', label: 'Home', icon: Home, hue: 'play' },
      { to: '/library', label: 'Games', icon: Library, hue: 'analysis' },
      { to: '/statistics', label: 'Reports', icon: ChartNoAxesCombined, hue: 'report' },
      { to: '/analysis', label: 'Analysis', icon: ScanSearch, hue: 'analysis' },
      { to: '/play', label: 'Play', icon: Swords, hue: 'play' },
    ],
  },
  {
    id: 'training',
    label: 'Training',
    items: [
      { to: '/training', label: 'Training', icon: Dumbbell, hue: 'train' },
      { to: '/puzzles', label: 'Puzzles', icon: Puzzle, hue: 'puzzle' },
      { to: '/training?section=mistakes', label: 'Mistake training', icon: Target, hue: 'play' },
      { to: '/training?section=openings', label: 'Opening trainer', icon: BookOpen, hue: 'open' },
      { to: '/training?section=endgames', label: 'Endgame trainer', icon: Trophy, hue: 'train' },
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    items: [
      { to: '/import', label: 'Import games', icon: Import, hue: 'neutral' },
      { to: '/openings', label: 'Opening explorer', icon: ListTree, hue: 'open' },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    items: [
      { to: '/profile', label: 'Profile', icon: CircleUser, hue: 'neutral' },
      { to: '/settings', label: 'Settings', icon: Settings, hue: 'neutral' },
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
      style={hueStyle(item.hue)}
      className={cx(
        'group relative flex h-10 items-center gap-3 rounded-xl px-1.5 text-[0.8125rem] transition-[background-color,color,box-shadow] duration-150',
        collapsed && 'justify-center px-0',
        current
          ? 'bg-[linear-gradient(180deg,var(--raised),color-mix(in_srgb,var(--raised)_80%,black))] font-semibold text-text shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--hue)_45%,transparent),0_2px_0_rgb(0_0_0/0.4)]'
          : 'text-muted hover:bg-raised/70 hover:text-text',
      )}
    >
      {current ? (
        <IconTile icon={item.icon} hue={item.hue} size="sm" solid />
      ) : (
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors group-hover:bg-[color-mix(in_srgb,var(--hue)_16%,transparent)] group-hover:text-(--hue)">
          <item.icon size={17} strokeWidth={2} />
        </span>
      )}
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
                className="eyebrow mb-1 flex h-7 w-full items-center justify-between rounded-md px-2 hover:text-text"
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
      className={cx('panel mt-3 flex items-center gap-2.5 p-2 transition-colors hover:border-line-strong hover:bg-raised', collapsed && 'justify-center border-transparent bg-transparent p-1 shadow-none')}
    >
      {user?.photo ? (
        <img src={user.photo} alt="" referrerPolicy="no-referrer" className="size-9 shrink-0 rounded-full ring-2 ring-accent/50" />
      ) : (
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(180deg,#ffb464,#ff8c32)] text-[0.875rem] font-bold text-on-accent shadow-[0_2px_0_var(--accent-deep)]">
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

/** Phone navigation: the five places people go most, and the full menu. */
const TABS: NavItem[] = [GROUPS[0]!.items[0]!, GROUPS[0]!.items[1]!, GROUPS[0]!.items[3]!, GROUPS[1]!.items[0]!]
function TabBar({ onMenu }: { onMenu: () => void }) {
  const { pathname, search } = useLocation()
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-sidebar/95 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
      {TABS.map((item) => {
        const current = isCurrent(item, pathname, search)
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end
            aria-current={current ? 'page' : undefined}
            style={hueStyle(item.hue)}
            className={cx('flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[0.6875rem] font-medium', current ? 'text-text' : 'text-muted')}
          >
            <span className={cx('flex h-7 w-12 items-center justify-center rounded-full transition-colors', current && 'bg-[color-mix(in_srgb,var(--hue)_20%,transparent)] text-(--hue)')}>
              <item.icon size={19} aria-hidden strokeWidth={2.1} />
            </span>
            {item.label === 'Training' ? 'Train' : item.label}
          </NavLink>
        )
      })}
      <button type="button" onClick={onMenu} aria-haspopup="dialog" className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[0.6875rem] font-medium text-muted">
        <span className="flex h-7 w-12 items-center justify-center">
          <Menu size={19} aria-hidden />
        </span>
        More
      </button>
    </nav>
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

      <div className="min-w-0 flex-1 bg-(image:--stage) bg-no-repeat">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-sidebar/95 px-3 backdrop-blur lg:hidden">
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
        <main id="main" ref={main} tabIndex={-1} className="page-in mx-auto max-w-[90rem] px-4 pt-5 pb-24 outline-none sm:px-6 lg:px-8 lg:pt-8 lg:pb-12" key={pathname}>
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      <TabBar onMenu={() => setDrawer(true)} />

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
