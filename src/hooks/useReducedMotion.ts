import { useSyncExternalStore } from 'react'
import { useSettings } from '@/contexts/SettingsContext'

const QUERY = '(prefers-reduced-motion: reduce)'
const subscribe = (notify: () => void) => {
  const media = window.matchMedia?.(QUERY)
  media?.addEventListener('change', notify)
  return () => media?.removeEventListener('change', notify)
}

/** True when either the operating system or the setting asks for less motion. */
export function useReducedMotion(): boolean {
  const system = useSyncExternalStore(subscribe, () => window.matchMedia?.(QUERY).matches ?? false)
  return useSettings().settings.reduceMotion || system
}
