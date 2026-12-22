import { useMemo } from 'react'
import { Card } from '@/components/ui'
import type { ReportFilter } from '@/features/stats/filters'
import { ratingHistories } from '@/features/stats/reports'
import type { StoredGame } from '@/types'
import { BlunderRuns, ErrorTrend, SpreadCard } from './Consistency'
import type { Data } from './model'
import { PeriodComparison } from './PeriodComparison'
import { AccuracyCard, RatingCard, RatingPools } from './ProgressCards'

export function ProgressTab({ games, data, filter, now, onFilter, onOpen }: { games: readonly StoredGame[]; data: Data; filter: ReportFilter; now: number; onFilter: (filter: ReportFilter) => void; onOpen: (id: string) => void }) {
  const histories = useMemo(() => ratingHistories(data.own), [data])
  return (
    <>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <RatingCard histories={histories} />
        <AccuracyCard data={data} onOpen={onOpen} choose />
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <PeriodComparison games={games} data={data} filter={filter} now={now} onFilter={onFilter} />
        <ErrorTrend data={data} />
      </div>
      <SpreadCard data={data} />
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <BlunderRuns data={data} />
        {histories.length > 1 && (
          <Card title="All rating pools">
            <RatingPools histories={histories} />
          </Card>
        )}
      </div>
    </>
  )
}
