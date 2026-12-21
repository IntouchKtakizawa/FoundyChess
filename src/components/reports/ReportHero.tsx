import { Puzzle, ScanSearch, Target } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyArt } from '@/components/ui/ChessArt'
import { buttonClass, IconTile, ResultStrip, type Hue } from '@/components/ui'
import { cx, plural } from '@/utils'
import { Legend, ResultBar } from './common'
import { percent, type Data } from './model'

function Side({ icon, hue, label, value, note, tone }: { icon: typeof Target; hue: Hue; label: string; value: string; note: React.ReactNode; tone?: 'accent' }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <IconTile icon={icon} hue={hue} />
      <div className="min-w-0">
        <dt className="eyebrow">{label}</dt>
        <dd className={cx('stat-num mt-1 text-[1.75rem]', tone === 'accent' && 'heat-text')}>{value}</dd>
        <dd className="mt-1 text-[0.8125rem] text-muted">{note}</dd>
      </div>
    </div>
  )
}

/** The headline of the page: the record, the score as one large figure, and what has been reviewed. */
export function ReportHero({ data }: { data: Data }) {
  const { overall } = data
  const reviewNote =
    data.accuracy === null ? (
      <>
        None reviewed yet.{' '}
        <Link to="/library" className="font-medium text-accent-text underline underline-offset-4">
          Pick a game
        </Link>
      </>
    ) : (
      `Mean of ${plural(data.trend.length, 'reviewed game')}, out of 100`
    )
  return (
    <section aria-label="Summary" className="panel-hero p-5 sm:p-7">
      <div aria-hidden className="lattice pointer-events-none absolute inset-0 -z-10" />
      <div className="relative grid grid-cols-1 gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0">
          <p className="eyebrow text-accent-text">Your record</p>
          <p data-testid="result-summary" className="display mt-1 text-lg text-muted sm:text-xl">
            {overall.games ? `${plural(overall.games, 'finished game')}, ${percent(overall.score)} of the points` : 'No finished games in this selection'}
          </p>
          {overall.games > 0 ? (
            <>
              <div className="mt-4 flex flex-wrap items-end gap-x-9 gap-y-4">
                <div aria-hidden>
                  <p className="stat-num heat-text text-[4rem] sm:text-[5rem]">{percent(overall.score)}</p>
                  <p className="eyebrow mt-2">Score</p>
                </div>
                <dl className="flex gap-6 pb-1 sm:gap-8">
                  {(
                    [
                      ['Won', overall.win, 'text-pos'],
                      ['Drawn', overall.draw, 'text-muted'],
                      ['Lost', overall.loss, 'text-neg'],
                    ] as const
                  ).map(([label, value, tone]) => (
                    <div key={label}>
                      <dt className="eyebrow">{label}</dt>
                      <dd className={cx('stat-num mt-1.5 text-[2.25rem] sm:text-[2.75rem]', tone)}>{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <ResultBar row={overall} className="mt-5" />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <Legend row={overall} />
              </div>
              {data.strip.length > 0 && (
                <div className="mt-4">
                  <p className="eyebrow mb-1.5">Last {data.strip.length} games, oldest first</p>
                  <ResultStrip results={data.strip} />
                </div>
              )}
            </>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
              <EmptyArt kind="reports" />
              <div className="max-w-sm text-sm text-muted">
                <p>Nothing finished falls inside these filters. Widen the date range, or import games to fill this page.</p>
                <Link to="/import" className={buttonClass('primary', 'md', 'mt-3')}>
                  Import games
                </Link>
              </div>
            </div>
          )}
        </div>
        <dl className="grid min-w-0 gap-5 border-line/80 sm:grid-cols-3 lg:grid-cols-1 lg:border-l lg:pl-8">
          <Side icon={Target} hue="analysis" label="Average accuracy" value={data.accuracy === null ? '–' : data.accuracy.toFixed(1)} note={reviewNote} tone={data.accuracy === null ? undefined : 'accent'} />
          <Side icon={ScanSearch} hue="report" label="Games reviewed" value={String(data.reviewed)} note={overall.games ? `of ${plural(data.own.length, 'game')} in view` : 'in this selection'} />
          <Side icon={Puzzle} hue="puzzle" label="Puzzle level" value={data.puzzles.length ? String(data.level) : '–'} note={data.puzzles.length ? `${data.solved} of ${data.puzzles.length} first tries solved` : 'No puzzles in this selection'} />
        </dl>
      </div>
    </section>
  )
}
