import { Link } from 'react-router'
import { EmptyArt } from '@/components/ui/ChessArt'
import { buttonClass, ResultStrip } from '@/components/ui'
import { describeSources } from '@/features/stats/reports'
import { plural } from '@/utils'
import { Figure, Legend, ResultBar } from './common'
import { percent, type Data } from './model'

/** The headline of the page: the record, where the games came from, and what has been analysed here. */
export function ReportHero({ data }: { data: Data }) {
  const { overall } = data
  const reviewNote =
    data.accuracy === null ? (
      <>
        None analysed yet.{' '}
        <Link to="/library" className="font-medium text-accent-text underline underline-offset-4">
          Pick a game
        </Link>
      </>
    ) : (
      `Mean of ${plural(data.trend.length, 'game')} analysed here, out of 100`
    )
  return (
    <section aria-label="Summary" className="panel p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <h2 data-testid="result-summary" className="display text-lg">
            {overall.games ? `${plural(overall.games, 'finished game')}, ${percent(overall.score)} of the points` : 'No finished games in this selection'}
          </h2>
          {data.own.length > 0 && <p className="mt-0.5 text-[0.8125rem] text-muted">Games in view: {describeSources(data.own)}.</p>}
          {overall.games > 0 ? (
            <>
              <ResultBar row={overall} className="mt-3" />
              <div className="mt-2">
                <Legend row={overall} />
              </div>
              {data.strip.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1.5 text-[0.8125rem] text-muted">Last {data.strip.length} games, oldest first</p>
                  <ResultStrip results={data.strip} />
                </div>
              )}
            </>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
              <EmptyArt kind="reports" className="h-20" />
              <div className="max-w-sm text-sm text-muted">
                <p>Nothing finished falls inside these filters. Widen the date range, or import games to fill this page.</p>
                <Link to="/import" className={buttonClass('secondary', 'md', 'mt-3')}>
                  Import games
                </Link>
              </div>
            </div>
          )}
        </div>
        <dl className="grid min-w-0 grid-cols-1 content-start gap-4 border-line sm:grid-cols-3 lg:border-l lg:pl-6">
          <Figure label="Average accuracy" value={data.accuracy === null ? '–' : data.accuracy.toFixed(1)} note={reviewNote} />
          <Figure label="Games analysed" value={String(data.reviewed)} note={`of ${plural(data.own.length, 'game')} in view`} />
          <Figure label="Puzzle level" value={data.puzzles.length ? String(data.level) : '–'} note={data.puzzles.length ? `${data.solved} of ${data.puzzles.length} first tries solved here` : 'No puzzles in this selection'} />
        </dl>
      </div>
    </section>
  )
}
