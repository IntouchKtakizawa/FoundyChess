import { useEffect, useRef, useState } from 'react'

/** Round steps between two values, at most `count` of them or a few more. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || 1
  const raw = span / count
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw
  const first = Math.ceil(min / step) * step
  const out: number[] = []
  for (let v = first; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100)
  return out
}

const DAY = 86_400_000
const UNITS = [
  { days: 1, unit: 'day', step: 1 },
  { days: 2, unit: 'day', step: 2 },
  { days: 7, unit: 'day', step: 7 },
  { days: 14, unit: 'day', step: 14 },
  { days: 31, unit: 'month', step: 1 },
  { days: 62, unit: 'month', step: 2 },
  { days: 92, unit: 'month', step: 3 },
  { days: 183, unit: 'month', step: 6 },
  { days: 366, unit: 'month', step: 12 },
  { days: 732, unit: 'month', step: 24 },
  { days: 1830, unit: 'month', step: 60 },
  { days: 3660, unit: 'month', step: 120 },
] as const

/** Calendar ticks (days, Mondays, months or years) between two moments, at most `count`, with labels that suit the step. */
export function timeTicks(from: number, to: number, count = 5): { at: number; label: string }[] {
  if (!(to > from)) return []
  const days = (to - from) / DAY
  const { unit, step } = UNITS.find((item) => days / item.days <= count) ?? UNITS[UNITS.length - 1]!
  const start = new Date(from)
  const year = start.getFullYear()
  const offset = step >= 7 ? (start.getDay() + 6) % 7 : 0
  const at = (index: number) =>
    unit === 'day'
      ? new Date(year, start.getMonth(), start.getDate() - offset + index * step).getTime()
      : step >= 12
        ? new Date((Math.floor(year / (step / 12)) + index) * (step / 12), 0, 1).getTime()
        : new Date(year, Math.floor(start.getMonth() / step) * step + index * step, 1).getTime()
  const out: { at: number; label: string }[] = []
  for (let index = 0; at(index) <= to; index += 1) {
    const time = at(index)
    if (time < from) continue
    const date = new Date(time)
    const label =
      unit === 'day'
        ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
        : step >= 12
          ? String(date.getFullYear())
          : date.toLocaleDateString('en-GB', date.getMonth() === 0 ? { month: 'short', year: 'numeric' } : { month: 'short' })
    out.push({ at: time, label })
  }
  return out
}

/** Width of the element the chart is drawn in. Measured again whenever `key` changes. */
export function useChartWidth(key: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(560)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    setWidth(node.clientWidth || 560)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => entry && setWidth(Math.round(entry.contentRect.width) || 560))
    observer.observe(node)
    return () => observer.disconnect()
  }, [key])
  return [ref, width] as const
}
