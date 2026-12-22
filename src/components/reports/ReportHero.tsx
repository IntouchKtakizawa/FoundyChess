import { Link } from 'react-router'
import { EmptyArt } from '@/components/ui/ChessArt'
import { buttonClass, ResultStrip } from '@/components/ui'
import { describeSources } from '@/features/stats/reports'
import { plural } from '@/utils'
import { Figure, Legend, ResultBar, textLink } from './common'
import { percent, type Data } from './model'

/** The headline of the page: the record, where the games came from, and what has been analysed here. */
export function ReportHero({ data }: { data: Data }) {
  const { overall } = data
  return (
    <section aria-label="Summary" className="panel p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-2">
        <div className="min-w-0">
          <h2 data-testid="result-summary" className="display text-[1.0625rem]">
            {overall.games ? `${plural(overall.games, 'finished game')}, ${percent(overall.score)} of the points` : 'No finished games in this selection'}
          </h2>
          {data.own.length > 0 && <p className="mt-0.5 text-[0.8125rem] text-muted">Games in view: {describeSources(data.own)}.</p>}
          {overall.games > 0 ? (
            <>
              <ResultBar row={overall} className="mt-3" />
              <div className="mt-2">
                <Legend row={overall} />
              </div>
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
        <div className="min-w-0 border-line max-lg:border-t max-lg:pt-4 lg:border-l lg:pl-8">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            <Figure
              label="Accuracy"
              value={data.accuracy === null ? '–' : data.accuracy.toFixed(1)}
              note={
                data.accuracy === null ? (
                  <Link to="/library" className={textLink}>
                    Review a game
                  </Link>
                ) : (
                  'mean, out of 100'
                )
              }
            />
            <Figure label="Reviewed" value={String(data.reviewed)} note={`of ${plural(data.own.length, 'game')}`} />
            <Figure label="Puzzle level" value={data.puzzles.length ? String(data.level) : '–'} note={data.puzzles.length ? `${data.solved} of ${data.puzzles.length} solved first try` : 'No puzzles in view'} />
          </dl>
          {data.strip.length > 0 && (
            <div className="mt-4">
              <p className="mb-1.5 text-[0.8125rem] text-muted">Last {data.strip.length} games, oldest first</p>
              <ResultStrip results={data.strip} className="[&>li]:h-3 [&>li]:rounded-xs" />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
