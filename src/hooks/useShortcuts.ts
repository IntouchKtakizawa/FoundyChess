import { useEffect, useRef } from 'react'

/** Page-level keys. Ignored while typing, on form controls, and when a dialog is open. */
export function useShortcuts(map: Record<string, () => void>): void {
  const latest = useRef(map)
  useEffect(() => {
    latest.current = map
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement
      if (target.closest('input, textarea, select, dialog, [role="slider"], [role="application"], [role="tablist"], [contenteditable]')) return
      const run = latest.current[event.key]
      if (!run) return
      event.preventDefault()
      run()
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}
