import { Link } from 'react-router'
import { buttonClass, Card } from '@/components/ui'
import { PHASE_LABELS } from '@/features/stats/aggregate'
import { PUZZLE_THEMES } from '@/features/puzzles/data'
import { plural } from '@/utils'
import { DataTable, ERROR_FILL, Figure, MeterRow, NotEnough } from './common'
import { CLASS_ORDER, INSIGHT_MINIMUM, percent, type Data } from './model'
import { PuzzleLevelCard } from './ProgressCards'

/** Strongest first. */
const SEVERITY = [
  { key: 'blunder', label: 'Blunders', color: ERROR_FILL.blunder },
  { key: 'missed', label: 'Missed', color: ERROR_FILL.missed },
  { key: 'mistake', label: 'Mistakes', color: ERROR_FILL.mistake },
  { key: 'inaccuracy', label: 'Inaccuracies', color: ERROR_FILL.inaccuracy },
] as const

function PhaseCard({ data }: { data: Data }) {
  const rate = (row: Data['phases'][number], key: (typeof SEVERITY)[number]['key']) => (row[key] / row.moves) * 100
  const total = (row: Data['phases'][number]) => SEVERITY.reduce((sum, item) => sum + rate(row, item.key), 0)
  const enough = (row: Data['phases'][number]) => row.moves >= INSIGHT_MINIMUM.phaseMoves
  const measured = data.phases.filter(enough)
  const scale = Math.max(1, ...measured.map(total))
  const worst = [...measured].sort((a, b) => total(b) - total(a))[0]
  return (
    <Card title="Mistakes per 100 moves">
      {!data.phases.length ? (
        <NotEnough>Review your own games to see in which phase you go wrong.</NotEnough>
      ) : (
        <div>
          {worst && measured.length > 1 && (
            <p className="mb-3 text-sm text-muted">
              Highest in the {worst.phase}: <b className="font-semibold text-text tabular-nums">{total(worst).toFixed(1)}</b> errors per 100 moves.
            </p>
          )}
          <ul className="space-y-4" aria-label="Errors per 100 moves in each phase">
            {data.phases.map((row) => (
              <li key={row.phase}>
                <div className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="font-semibold">{PHASE_LABELS[row.phase]}</span>
                  <span className="text-muted tabular-nums">
                    {enough(row) ? total(row).toFixed(1) : '–'} · {plural(row.moves, 'move')}
                  </span>
                </div>
                <div aria-hidden className="h-3.5 overflow-hidden rounded bg-well">
                  <div className="flex h-full gap-0.5" style={{ width: enough(row) ? `${(total(row) / scale) * 100}%` : 0 }}>
                    {SEVERITY.map((item) => rate(row, item.key) > 0 && <span key={item.key} className="h-full" style={{ flexGrow: rate(row, item.key), flexBasis: 0, background: item.color }} />)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {measured.length < data.phases.length && <p className="mt-3 text-[0.8125rem] text-muted">A rate needs {INSIGHT_MINIMUM.phaseMoves} of your reviewed moves in the phase.</p>}
          <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-muted">
            {SEVERITY.map((item) => (
              <span key={item.key} className="flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: item.color }} />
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
  // Book moves were not worked out at the board, so they count neither for nor against.
  const decided = total - (data.classes.book ?? 0)
  const strong = (data.classes.brilliant ?? 0) + (data.classes.great ?? 0) + (data.classes.best ?? 0)
  return (
    <Card title="Your moves by quality">
      {total ? (
        <>
          <dl className="mb-4 grid grid-cols-2 gap-4">
            <Figure label="Best or better" value={percent(decided ? strong / decided : null)} tone="pos" note={`${strong.toLocaleString('en')} of ${decided.toLocaleString('en')} moves after the book`} />
            <Figure label="Blunders" value={String(data.classes.blunder ?? 0)} tone={data.classes.blunder ? 'neg' : undefined} note={`${percent(decided ? (data.classes.blunder ?? 0) / decided : null)} of moves after the book`} />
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
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      <PhaseCard data={data} />
      <QualityCard data={data} />
    </div>
  )
}

export function TacticsTab({ data }: { data: Data }) {
  const ranked = data.themes.filter((row) => row.attempts >= INSIGHT_MINIMUM.themeAttempts)
  const rest = data.themes.filter((row) => row.attempts < INSIGHT_MINIMUM.themeAttempts)
  const weakest = ranked[0]
  const known = weakest && PUZZLE_THEMES.some((theme) => theme.id === weakest.id)
  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      <PuzzleLevelCard data={data} />
      <Card title="Tactics, weakest first">
        {data.themes.length ? (
          <>
            <ul className="space-y-3" data-testid="theme-rates">
              {[...ranked, ...rest].map((row) => (
                <MeterRow
                  key={row.id}
                  cols="grid-cols-[8rem_minmax(0,1fr)_6.5rem]"
                  label={row.label}
                  share={ranked.includes(row) ? row.rate : 0}
                  color={'var(--accent)'}
                  value={ranked.includes(row) ? `${percent(row.rate)} of ${row.attempts}` : `${row.solved} of ${row.attempts}`}
                />
              ))}
            </ul>
            {rest.length > 0 && <p className="mt-3 text-[0.8125rem] text-muted">Themes with fewer than {INSIGHT_MINIMUM.themeAttempts} first tries are listed last and not ranked.</p>}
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
