import { Link } from 'react-router'
import { buttonClass, Card } from '@/components/ui'
import { PHASE_LABELS } from '@/features/stats/aggregate'
import { PUZZLE_THEMES } from '@/features/puzzles/data'
import { plural } from '@/utils'
import { DataTable, Figure, MeterRow, NotEnough } from './common'
import { CLASS_ORDER, percent, type Data } from './model'
import { PuzzleLevelCard } from './ProgressCards'

/** Severity is ordered, so it is one hue from strong to weak. */
const SEVERITY = [
  { key: 'blunder', label: 'Blunders', color: 'var(--c-blunder)' },
  { key: 'missed', label: 'Missed wins', color: 'var(--c-missed)' },
  { key: 'mistake', label: 'Mistakes', color: 'var(--c-mistake)' },
  { key: 'inaccuracy', label: 'Inaccuracies', color: 'var(--c-inaccuracy)' },
] as const

function PhaseCard({ data }: { data: Data }) {
  const rate = (row: Data['phases'][number], key: (typeof SEVERITY)[number]['key']) => (row[key] / row.moves) * 100
  const total = (row: Data['phases'][number]) => SEVERITY.reduce((sum, item) => sum + rate(row, item.key), 0)
  const scale = Math.max(1, ...data.phases.map(total))
  const worst = [...data.phases].sort((a, b) => total(b) - total(a))[0]
  return (
    <Card title="Mistakes per 100 moves" eyebrow="By phase of the game">
      {!data.phases.length || !worst ? (
        <NotEnough>Review your own games to see in which phase you go wrong.</NotEnough>
      ) : (
        <div>
          <p className="stat-num heat-text text-[2.5rem]">{total(worst).toFixed(1)}</p>
          <p className="eyebrow mt-1.5 mb-4">Per 100 moves in the {worst.phase}, your weakest phase</p>
          <ul className="space-y-4" aria-label="Errors per 100 moves in each phase">
            {data.phases.map((row) => (
              <li key={row.phase}>
                <div className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="font-semibold">{PHASE_LABELS[row.phase]}</span>
                  <span className="text-muted tabular-nums">
                    {total(row).toFixed(1)} · {plural(row.moves, 'move')}
                  </span>
                </div>
                <div aria-hidden className="h-6 overflow-hidden rounded-full bg-well shadow-[inset_0_1px_3px_rgb(0_0_0/0.4)]">
                  <div className="flex h-full gap-0.5" style={{ width: `${(total(row) / scale) * 100}%` }}>
                    {SEVERITY.map((item) => rate(row, item.key) > 0 && <span key={item.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flexGrow: rate(row, item.key), flexBasis: 0, background: item.color }} />)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-muted">
            {SEVERITY.map((item) => (
              <span key={item.key} className="flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-full" style={{ background: item.color }} />
                {item.label}
              </span>
            ))}
          </p>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-muted hover:text-text">Show as table</summary>
            <DataTable head={['Phase', 'Your moves', 'Inaccuracies', 'Mistakes', 'Missed', 'Blunders']}>
              {data.phases.map((row) => (
                <tr key={row.phase}>
                  <td>{PHASE_LABELS[row.phase]}</td>
                  <td>{row.moves}</td>
                  <td>{row.inaccuracy}</td>
                  <td>{row.mistake}</td>
                  <td>{row.missed}</td>
                  <td>{row.blunder}</td>
                </tr>
              ))}
            </DataTable>
          </details>
        </div>
      )}
    </Card>
  )
}

function QualityCard({ data }: { data: Data }) {
  const total = Object.values(data.classes).reduce((sum, value) => sum + (value ?? 0), 0)
  const strong = (data.classes.brilliant ?? 0) + (data.classes.great ?? 0) + (data.classes.best ?? 0)
  return (
    <Card title="Your moves by quality" eyebrow="Engine review">
      {total ? (
        <>
          <dl className="mb-4 grid grid-cols-2 gap-4">
            <Figure label="Best or better" value={percent(strong / total)} tone="pos" note={`${strong.toLocaleString('en')} of ${total.toLocaleString('en')} moves`} />
            <Figure label="Blunders" value={String(data.classes.blunder ?? 0)} tone={data.classes.blunder ? 'neg' : undefined} note={`${percent((data.classes.blunder ?? 0) / total)} of moves`} />
          </dl>
          <ul className="space-y-2" data-testid="move-classes">
            {CLASS_ORDER.filter((name) => data.classes[name]).map((name) => (
              <MeterRow key={name} label={<span className="capitalize">{name}</span>} share={(data.classes[name] ?? 0) / total} color={`var(--c-${name})`} value={data.classes[name]} />
            ))}
          </ul>
        </>
      ) : (
        <NotEnough>Review your own games to see how your moves were rated.</NotEnough>
      )}
    </Card>
  )
}

export function BlundersTab({ data }: { data: Data }) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <PhaseCard data={data} />
      <QualityCard data={data} />
    </div>
  )
}

export function TacticsTab({ data }: { data: Data }) {
  const weakest = data.themes[0]
  const known = weakest && PUZZLE_THEMES.some((theme) => theme.id === weakest.id)
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <PuzzleLevelCard data={data} />
      <Card title="Tactics, weakest first" eyebrow="Puzzle themes">
        {data.themes.length ? (
          <>
            <ul className="space-y-3" data-testid="theme-rates">
              {data.themes.map((row) => (
                <MeterRow
                  key={row.id}
                  cols="grid-cols-[8rem_minmax(0,1fr)_6.5rem]"
                  label={row.label}
                  share={row.rate}
                  color={row.rate < 0.5 ? 'var(--c-mistake)' : 'var(--accent)'}
                  value={`${percent(row.rate)} of ${row.attempts}`}
                />
              ))}
            </ul>
            {weakest && known && (
              <Link to={`/puzzles?theme=${encodeURIComponent(weakest.id)}`} className={buttonClass('primary', 'md', 'mt-5')}>
                Practise {weakest.label}
              </Link>
            )}
          </>
        ) : (
          <NotEnough>Puzzles you solve are counted here by theme.</NotEnough>
        )}
      </Card>
    </div>
  )
}
