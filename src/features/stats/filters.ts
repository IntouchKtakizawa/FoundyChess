import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import { dayRange } from '@/features/games/view'
import type { StatsFilter } from './aggregate'

const DAY = 86_400_000

/** Days counted back from now, 0 for all time, or a range of calendar days. */
export type Period = 0 | 30 | 90 | 365 | 'custom'

/** The filters of the report page as the controls and the address bar hold them. */
export interface ReportFilter {
  period: Period
  /** Calendar days ("2026-03-09"), or empty. Used with the custom period only. */
  from: string
  to: string
  speed: StatsFilter['speed']
  source: StatsFilter['source']
  side: NonNullable<StatsFilter['side']>
  rated: boolean
  strength: NonNullable<StatsFilter['strength']>
}

export const NO_FILTER: ReportFilter = { period: 0, from: '', to: '', speed: 'all', source: 'all', side: 'all', rated: false, strength: 'all' }

const KEYS = ['period', 'from', 'to', 'speed', 'source', 'side', 'rated', 'strength'] as const

/** A real calendar day, or an empty string. "2026-02-31" is not one. */
function day(value: string | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '')
  if (!match) return ''
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return date.getMonth() === Number(match[2]) - 1 && date.getDate() === Number(match[3]) ? match[0] : ''
}

const pick = <T extends string>(value: string | null, allowed: readonly string[]): T | 'all' => (value && allowed.includes(value) ? (value as T) : 'all')

/** Reads the filters from the address. Anything unknown falls back to "all". */
export function readFilter(params: URLSearchParams): ReportFilter {
  const period = params.get('period')
  const custom = period === 'custom'
  return {
    period: custom ? 'custom' : period === '30' || period === '90' || period === '365' ? (Number(period) as Period) : 0,
    from: custom ? day(params.get('from')) : '',
    to: custom ? day(params.get('to')) : '',
    speed: pick(params.get('speed'), Object.keys(SPEED_LABELS)),
    source: pick(params.get('source'), Object.keys(SOURCE_LABELS)),
    side: pick(params.get('side'), ['w', 'b']),
    rated: params.get('rated') === '1',
    strength: pick(params.get('strength'), ['lower', 'similar', 'higher']),
  }
}

/** Writes the filters into a copy of the address. Defaults are left out and every other parameter is kept. */
export function writeFilter(params: URLSearchParams, filter: ReportFilter): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const key of KEYS) next.delete(key)
  if (filter.period) next.set('period', String(filter.period))
  if (filter.period === 'custom') {
    if (filter.from) next.set('from', filter.from)
    if (filter.to) next.set('to', filter.to)
  }
  for (const key of ['speed', 'source', 'side', 'strength'] as const) if (filter[key] !== 'all') next.set(key, filter[key])
  if (filter.rated) next.set('rated', '1')
  return next
}

/** The address of another report tab with the same filters. */
export function tabSearch(params: URLSearchParams, tab: string): string {
  const next = new URLSearchParams(params)
  if (tab === 'overview') next.delete('tab')
  else next.set('tab', tab)
  const text = next.toString()
  return text ? `?${text}` : ''
}

export const isFiltered = (filter: ReportFilter): boolean => writeFilter(new URLSearchParams(), filter).size > 0

export function toStatsFilter(filter: ReportFilter, now: number = Date.now()): StatsFilter {
  const { speed, source, side, rated, strength } = filter
  const rest = { speed, source, side, rated, strength }
  if (filter.period === 'custom') {
    const { since, until } = dayRange(filter.from, filter.to)
    return { from: since ?? null, to: until ?? null, ...rest }
  }
  return { from: filter.period ? now - filter.period * DAY : null, to: null, ...rest }
}

/**
 * The period of equal length directly before the chosen one. The two never share a moment. Null when
 * the choice has no start or runs backwards. Custom ranges count calendar days, so a clock change
 * does not shift them; a range without an end runs to the end of today.
 */
export function previousPeriod(filter: ReportFilter, now: number = Date.now()): { from: number; to: number } | null {
  const { from, to } = toStatsFilter(filter, now)
  if (from === null) return null
  if (filter.period !== 'custom') return { from: from - (now - from), to: from - 1 }
  const end = to ?? new Date(now).setHours(23, 59, 59, 999)
  if (end < from) return null
  const days = Math.round((end - from) / DAY)
  const start = new Date(from)
  start.setDate(start.getDate() - days)
  return { from: start.getTime(), to: from - 1 }
}
