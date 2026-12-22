import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useCollection, useStore } from './AccountContext'
import { defaultSettings, loadSettings, sanitizeSettings, saveSettings, SYNCED_SETTINGS, type Settings } from './settings'

interface SettingsValue {
  settings: Settings
  update: (patch: Partial<Settings>) => void
  reset: () => void
  resolvedTheme: 'dark' | 'light'
}

const SettingsContext = createContext<SettingsValue | null>(null)
const RECORD = 'preferences'

export function SettingsProvider({ children }: { children: ReactNode }) {
  const store = useStore()
  const meta = useCollection('meta')
  const [settings, setSettings] = useState(loadSettings)
  const [systemLight, setSystemLight] = useState(() => matchMedia('(prefers-color-scheme: light)').matches)
  const applied = useRef(0)
  const appliedStore = useRef(store)

  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: light)')
    const listener = () => setSystemLight(query.matches)
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }, [])

  // Preferences that arrive from another device replace the local copy.
  const record = meta?.find((item) => item.id === RECORD)
  useEffect(() => {
    // Another profile has its own preferences, however old they are.
    if (appliedStore.current !== store) {
      appliedStore.current = store
      applied.current = 0
    }
    if (!record || record.updatedAt <= applied.current) return
    applied.current = record.updatedAt
    setSettings((current) => {
      // Only synced keys are taken, so another device cannot change this one's engine limits.
      const incoming = Object.fromEntries(Object.entries(record.value).filter(([key]) => (SYNCED_SETTINGS as readonly string[]).includes(key)))
      const next = sanitizeSettings({ ...current, ...incoming }, current)
      saveSettings(next)
      return next
    })
  }, [record, store])

  const resolvedTheme = settings.theme === 'system' ? (systemLight ? 'light' : 'dark') : settings.theme
  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
    document.documentElement.toggleAttribute('data-reduce-motion', settings.reduceMotion)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolvedTheme === 'dark' ? '#0D0F12' : '#EFF1F4')
  }, [resolvedTheme, settings.reduceMotion])

  const update = useCallback(
    (patch: Partial<Settings>) => {
      const next = sanitizeSettings({ ...settings, ...patch }, settings)
      setSettings(next)
      saveSettings(next)
      if (SYNCED_SETTINGS.some((key) => key in patch)) {
        const updatedAt = Date.now()
        applied.current = updatedAt
        const value = Object.fromEntries(SYNCED_SETTINGS.map((key) => [key, next[key]]))
        void store.put('meta', { id: RECORD, updatedAt, value })
      }
    },
    [settings, store],
  )

  const value = useMemo<SettingsValue>(
    () => ({ settings, update, reset: () => update(defaultSettings()), resolvedTheme }),
    [resolvedTheme, settings, update],
  )
  return <SettingsContext value={value}>{children}</SettingsContext>
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext)
  if (!value) throw new Error('useSettings must be used inside SettingsProvider')
  return value
}
