import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Button, Segmented, Select, Skeleton } from '@/components/ui'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import type { StatsFilter } from '@/features/stats/aggregate'
import type { GameSource, Speed } from '@/types'
import { plural } from '@/utils'
import { RANGES } from './model'

/** Period, time control and platform as one compact toolbar, with the size of the selection on the right. */
export function FilterBar({
  days,
  speed,
  source,
  count,
  onDays,
  onSpeed,
  onSource,
}: {
  days: number
  speed: StatsFilter['speed']
  source: StatsFilter['source']
  count: number
  onDays: (value: number) => void
  onSpeed: (value: StatsFilter['speed']) => void
  onSource: (value: StatsFilter['source']) => void
}) {
  const filtered = days !== 0 || speed !== 'all' || source !== 'all'
  return (
    <div role="group" aria-label="Filters" className="panel flex flex-wrap items-center gap-2 p-2">
      <span className="flex items-center gap-1.5 px-2 text-[0.75rem] font-semibold tracking-wide text-muted uppercase">
        <SlidersHorizontal size={14} aria-hidden />
        Filter
      </span>
      <Segmented label="Date range" value={days} onChange={onDays} options={RANGES} />
      <Select label="Time control" hideLabel value={speed} onChange={(event) => onSpeed(event.target.value as Speed | 'all')}>
        <option value="all">All time controls</option>
        {Object.entries(SPEED_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      <Select label="Platform" hideLabel value={source} onChange={(event) => onSource(event.target.value as GameSource | 'all')}>
        <option value="all">All platforms</option>
        {Object.entries(SOURCE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      {filtered && (
        <Button
          size="sm"
          variant="ghost"
          icon={RotateCcw}
          onClick={() => {
            onDays(0)
            onSpeed('all')
            onSource('all')
          }}
        >
          Reset
        </Button>
      )}
      <p className="ml-auto px-2 text-[0.8125rem] text-muted" aria-live="polite">
        {plural(count, 'game')} in view
      </p>
    </div>
  )
}

/** The shape of the page while the collections load. */
export function ReportSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading reports</span>
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-11 w-full max-w-xl" />
      <Skeleton className="h-14" />
      <Skeleton className="h-64 rounded-[20px]" />
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  )
}
