import { ChartNoAxesCombined } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { FilterBar, ReportSkeleton } from '@/components/reports/FilterBar'
import { BlundersTab, TacticsTab } from '@/components/reports/MistakesTabs'
import { buildReport, TABS, type TabId } from '@/components/reports/model'
import { OpeningsTab } from '@/components/reports/OpeningsTab'
import { OverviewTab } from '@/components/reports/OverviewTab'
import { CompareTab } from '@/components/reports/CompareTab'
import { ConversionTab } from '@/components/reports/PlayTabs'
import { TimeTab } from '@/components/reports/TimeTab'
import { buttonClass, EmptyState, PageHeader, Tabs } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import { useCollection } from '@/contexts/AccountContext'
import type { StatsFilter } from '@/features/stats/aggregate'
import { timeUse } from '@/features/stats/reports'
import { useBook } from '@/hooks/useBook'
import { plural } from '@/utils'

export default function StatisticsPage() {
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const attempts = useCollection('attempts')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab: TabId = TABS.some((item) => item.value === params.get('tab')) ? (params.get('tab') as TabId) : 'overview'
  const [days, setDays] = useState(0)
  const [speed, setSpeed] = useState<StatsFilter['speed']>('all')
  const [source, setSource] = useState<StatsFilter['source']>('all')
  const { book } = useBook(tab === 'openings' || tab === 'overview')
  const data = useMemo(() => (games && reviews && attempts ? buildReport(games, reviews, attempts, days, speed, source) : null), [attempts, days, games, reviews, source, speed])
  // Parsing every PGN for clock times is the slowest report, so it waits until its tab is open.
  const clocks = useMemo(() => (tab === 'time' && data ? timeUse(data.own) : null), [data, tab])
  if (!data || !games || !attempts) return <ReportSkeleton />

  if (!games.length && !attempts.length) {
    return (
      <>
        <PageHeader title="Reports" icon={ChartNoAxesCombined} hue="report" />
        <EmptyState
          icon={ChartNoAxesCombined}
          art={<EmptyArt kind="reports" className="h-36" />}
          title="No statistics yet"
          action={
            <Link to="/import" className={buttonClass('primary', 'lg')}>
              Import games
            </Link>
          }
        >
          Every number on this page comes from your own games and puzzles. Import some games or solve a few puzzles to start.
        </EmptyState>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Reports"
        eyebrow="Your performance"
        icon={ChartNoAxesCombined}
        hue="report"
        intro="Every figure is counted from your own imported and reviewed games, and your puzzle attempts."
      />
      <Tabs<TabId> label="Report" value={tab} options={TABS} onChange={(value) => setParams(value === 'overview' ? {} : { tab: value }, { replace: true })} className="mb-3" />
      <FilterBar days={days} speed={speed} source={source} count={data.own.length} onDays={setDays} onSpeed={setSpeed} onSource={setSource} />
      {data.unassigned > 0 && (
        <p className="mt-3 text-sm text-muted">
          {plural(data.unassigned, 'saved game is', 'saved games are')} left out because your side is not known. Open such a game in Analysis and choose the side you played to include it.
        </p>
      )}

      <div key={tab} className="page-in mt-4 space-y-4">
        {tab === 'overview' && <OverviewTab data={data} onOpen={(id) => void navigate(`/analysis?game=${encodeURIComponent(id)}`)} book={book} />}
        {tab === 'blunders' && <BlundersTab data={data} />}
        {tab === 'tactics' && <TacticsTab data={data} />}
        {tab === 'conversion' && <ConversionTab data={data} />}
        {tab === 'time' && clocks && <TimeTab use={clocks} />}
        {tab === 'compare' && <CompareTab data={data} />}
        {tab === 'openings' && <OpeningsTab data={data} book={book} />}
      </div>
    </>
  )
}
