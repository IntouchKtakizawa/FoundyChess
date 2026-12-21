import { Link } from 'react-router'
import { Card } from '@/components/ui'
import type { OpeningBook } from '@/features/openings/book'
import { Heatmap } from './Heatmap'
import { Insights } from './Insights'
import { insightsFor, type Data } from './model'
import { OpeningCards } from './OpeningCards'
import { AccuracyCard, RatingCard } from './ProgressCards'
import { ReportHero } from './ReportHero'
import { ColourCard, ImportedRatings, SpeedCard } from './Splits'

export function OverviewTab({ data, onOpen, book }: { data: Data; onOpen: (id: string) => void; book: OpeningBook | null }) {
  return (
    <>
      <ReportHero data={data} />
      <Insights items={insightsFor(data)} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <RatingCard data={data} />
        <AccuracyCard data={data} onOpen={onOpen} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,5fr)]">
        <ColourCard data={data} />
        <SpeedCard data={data} />
        <Card title="Activity" eyebrow="Last 18 weeks" className="lg:col-span-2 xl:col-span-1">
          <Heatmap weeks={data.weeks} />
        </Card>
      </div>
      <Card
        title="Opening performance"
        eyebrow="What you play"
        action={
          <Link to="/statistics?tab=openings" className="text-sm font-medium text-accent-text underline underline-offset-4">
            All openings
          </Link>
        }
      >
        <OpeningCards games={data.own} book={book} limit={3} />
      </Card>
      <ImportedRatings ratings={data.ratings} />
    </>
  )
}
