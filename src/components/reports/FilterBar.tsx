import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Button, Segmented, Select, Skeleton } from '@/components/ui'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import { isFiltered, NO_FILTER, type Period, type ReportFilter } from '@/features/stats/filters'
import { cx, dayKey, plural } from '@/utils'

const PERIODS: { value: Period; label: string }[] = [
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 365, label: '1 year' },
  { value: 0, label: 'All time' },
  { value: 'custom', label: 'Custom' },
]

/** One set of filters for every report, with the size of the selection beside it. */
export function FilterBar({ filter, count, total, knowsRated, onChange }: { filter: ReportFilter; count: number; total: number; knowsRated: boolean; onChange: (filter: ReportFilter) => void }) {
  const [open, setOpen] = useState(false)
  const set = (change: Partial<ReportFilter>) => onChange({ ...filter, ...change })
  const more = [filter.speed !== 'all', filter.source !== 'all', filter.side !== 'all', filter.strength !== 'all', filter.rated].filter(Boolean).length
  const backwards = filter.from && filter.to && filter.from > filter.to
  const dates = (
    <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
      {(['from', 'to'] as const).map((key) => (
        <label key={key} className="flex flex-1 items-center gap-2 text-[0.8125rem] text-muted sm:flex-none">
          {key === 'from' ? 'From' : 'To'}
          <input type="date" className="field min-h-10 min-w-0 text-sm pointer-coarse:min-h-11" value={filter[key]} max={dayKey()} aria-invalid={backwards ? true : undefined} onChange={(event) => set({ [key]: event.target.value })} />
        </label>
      ))}
    </div>
  )
  return (
    <div role="group" aria-label="Filters" className="data-tools">
      <Segmented label="Date range" value={filter.period} onChange={(period) => set({ period })} options={PERIODS} className="max-sm:w-full max-sm:[&_label]:px-1.5" />
      {filter.period === 'custom' && dates}
      <button type="button" aria-expanded={open} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 text-[0.8125rem] font-medium pointer-coarse:min-h-11 sm:hidden" onClick={() => setOpen((value) => !value)}>
        <SlidersHorizontal size={14} aria-hidden />
        {more ? `Filters (${more})` : 'Filters'}
      </button>
      <div className={cx('w-full grid-cols-2 gap-2 sm:contents', open ? 'grid' : 'hidden')}>
        <Select label="Time control" hideLabel value={filter.speed} onChange={(event) => set({ speed: event.target.value as ReportFilter['speed'] })}>
          <option value="all">All time controls</option>
          {Object.entries(SPEED_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select label="Platform" hideLabel value={filter.source} onChange={(event) => set({ source: event.target.value as ReportFilter['source'] })}>
          <option value="all">All sites</option>
          {Object.entries(SOURCE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select label="Colour" hideLabel value={filter.side} onChange={(event) => set({ side: event.target.value as ReportFilter['side'] })}>
          <option value="all">Both colours</option>
          <option value="w">White</option>
          <option value="b">Black</option>
        </Select>
        <Select label="Opponent strength" hideLabel value={filter.strength} onChange={(event) => set({ strength: event.target.value as ReportFilter['strength'] })}>
          <option value="all">All opponents</option>
          <option value="higher">Rated 100+ above you</option>
          <option value="similar">Rated within 99</option>
          <option value="lower">Rated 100+ below you</option>
        </Select>
        {(knowsRated || filter.rated) && (
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-[0.8125rem] pointer-coarse:min-h-11" title="Games that do not say whether they were rated are left out">
            <input type="checkbox" className="size-4 accent-(--accent)" checked={filter.rated} onChange={(event) => set({ rated: event.target.checked })} />
            Known rated only
          </label>
        )}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {isFiltered(filter) && (
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => onChange(NO_FILTER)}>
            Reset
          </Button>
        )}
        <p className="text-[0.8125rem] whitespace-nowrap text-muted tabular-nums" aria-live="polite" data-testid="filter-count">
          <b className="font-semibold text-text">{count.toLocaleString('en')}</b> of {plural(total, 'game')}
        </p>
      </div>
      {backwards && (
        <p role="alert" className="w-full text-[0.8125rem] text-neg">
          The start date is after the end date, so no game can match. Change one of them.
        </p>
      )}
    </div>
  )
}

/** The shape of the page while the collections load. */
export function ReportSkeleton() {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">Loading reports</span>
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-11 w-full max-w-3xl" />
      <Skeleton className="h-12" />
      <Skeleton className="h-40 rounded-xl" />
      <div className="grid gap-3 xl:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  )
}
