import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Card } from '@/components/ui'
import { tabSearch } from '@/features/stats/filters'
import { ratingHistories } from '@/features/stats/reports'
import { formatDate } from '@/utils'
import { GroupTable, NotEnough, textLink } from './common'
import { Heatmap } from './Heatmap'
import { Insights } from './Insights'
import { insightsFor, type Data } from './model'
import { AccuracyCard, RatingCard } from './ProgressCards'
import { ReportHero } from './ReportHero'
import { SplitsCard } from './Splits'

export function OverviewTab({ data, until, onOpen }: { data: Data; /** End of the chosen period, or null for today. */ until: number | null; onOpen: (id: string) => void }) {
  const [params] = useSearchParams()
  const histories = useMemo(() => ratingHistories(data.own), [data])
  const more = (tab: string, label: string) => (
    <Link to={{ pathname: '/statistics', search: tabSearch(params, tab) }} className={`text-[0.8125rem] whitespace-nowrap ${textLink}`}>
      {label}
    </Link>
  )
  return (
    <>
      <ReportHero data={data} />
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <Insights items={insightsFor(data)} />
        <Card title={until ? `Activity, 18 weeks to ${formatDate(until)}` : 'Activity, last 18 weeks'}>
          <Heatmap weeks={data.weeks} period={until ? `in the 18 weeks to ${formatDate(until)}` : undefined} />
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <RatingCard histories={histories} height={180} />
        <AccuracyCard data={data} onOpen={onOpen} height={180} action={more('progress', 'Progress')} />
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <SplitsCard data={data} />
        <Card title="Openings you play most" action={more('openings', 'All openings')}>
          {data.openings.length ? <GroupTable rows={data.openings.slice(0, 7)} first="Opening" /> : <NotEnough>No games with a recognised opening in this selection.</NotEnough>}
        </Card>
      </div>
    </>
  )
}
