import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { buttonClass, Card, Notice } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { defaultPair, gameFigures, reviewMismatch, type GameFigures } from '@/features/stats/compare'
import { formatScore } from '@/features/engine/score'
import type { StoredGame } from '@/types'
import { DataTable, NotEnough } from './common'
import { ClassTable, COLORS, CompareTable } from './compare/CompareTable'
import { GameSelect } from './compare/GameSelect'
import { percent, type Data } from './model'
import { MoveChart } from './time/MoveChart'

/** Two games side by side, from the account owner's point of view. The choice is kept in the address. */
export function CompareTab({ data }: { data: Data }) {
  const [params, setParams] = useSearchParams()
  const every = useCollection('games')
  const owned = useMemo(() => (every ?? data.own).filter((game) => game.userSide !== null), [data.own, every])
  // The filters above narrow the lists. A game that is already chosen stays, whatever they say.
  const newest = useMemo(() => [...data.own].reverse(), [data.own])
  const [a, b] = useMemo(() => {
    const defaults = defaultPair(data.own, data.map)
    const linked = (key: string) => owned.find((game) => game.id === params.get(key)) ?? null
    const [left, right] = [linked('a'), linked('b')]
    const fill = (taken: StoredGame | null) => defaults.find((game) => game.id !== taken?.id) ?? null
    const first = left ?? (params.has('a') ? null : fill(right))
    return [first, right ?? (params.has('b') ? null : fill(first))]
  }, [data.map, data.own, owned, params])
  const figures = useMemo(() => [a && gameFigures(a, data.map.get(a.id)), b && gameFigures(b, data.map.get(b.id))] as const, [a, b, data.map])

  const choose = (key: 'a' | 'b') => (id: string) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now)
        next.set('tab', 'compare')
        if (a) next.set('a', a.id)
        if (b) next.set('b', b.id)
        next.set(key, id)
        return next
      },
      { replace: true },
    )

  if (owned.length < 2) {
    return (
      <Card>
        <NotEnough>Two games in which your side is known are needed for a comparison. {owned.length ? 'There is one so far.' : 'There are none yet.'}</NotEnough>
        <Link to="/import" className={buttonClass('primary', 'md', 'mt-3')}>
          Import games
        </Link>
      </Card>
    )
  }
  const lost = (['a', 'b'] as const).filter((key) => params.has(key) && !owned.some((game) => game.id === params.get(key)))
  const [left, right] = figures
  return (
    <>
      <section aria-label="Choose two games" className="grid gap-3 sm:grid-cols-2 sm:gap-5">
        <GameSelect label="Game A" value={a} games={newest.filter((game) => game.id !== b?.id)} reviewed={(game) => data.map.has(game.id)} onChange={choose('a')} />
        <GameSelect label="Game B" value={b} games={newest.filter((game) => game.id !== a?.id)} reviewed={(game) => data.map.has(game.id)} onChange={choose('b')} />
      </section>
      {lost.length > 0 && (
        <Notice tone="error">
          {lost.length === 2 ? 'The games in this address are' : `Game ${lost[0]!.toUpperCase()} in this address is`} not among your games on this device, or your side is not known. Choose another game above.
        </Notice>
      )}
      {left && right && left.game.id !== right.game.id ? (
        <Comparison a={left} b={right} />
      ) : (
        !lost.length && <NotEnough>{a && a.id === b?.id ? 'Both choices are the same game. Choose another one to compare it with.' : 'Choose two games to compare them. Fewer than two games match the filters above.'}</NotEnough>
      )}
    </>
  )
}

function Comparison({ a, b }: { a: GameFigures; b: GameFigures }) {
  const missing = ([['A', a], ['B', b]] as const).filter(([, figures]) => !figures.review)
  const mismatch = a.review && b.review ? reviewMismatch(a.review.source, b.review.source) : null
  return (
    <>
      {missing.map(([name, { game }]) => (
        <Notice
          key={name}
          action={
            <Link to={`/analysis?game=${encodeURIComponent(game.id)}&review`} className={buttonClass('secondary', 'sm')}>
              Review game {name}
            </Link>
          }
        >
          Game {name} has no review yet, so its accuracy, move classes and evaluation are not known.
        </Notice>
      ))}
      {mismatch && <Notice>{mismatch}</Notice>}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <Card title="Side by side">
          <CompareTable a={a} b={b} />
        </Card>
        <div className="space-y-4">
          <Card title="Evaluation from your side">
            <EvaluationChart a={a} b={b} />
          </Card>
          <Card title="Move classes">
            <ClassTable a={a} b={b} />
          </Card>
        </div>
      </div>
      <details className="text-sm text-muted">
        <summary className="w-fit cursor-pointer py-2 font-medium text-text">What the figures mean</summary>
        <ul className="max-w-3xl list-disc space-y-1.5 pl-5">
          <li>Evaluation is the engine's expected score for you: 100% is a won position, 50% is level. Both games are lined up by move number.</li>
          <li>Consistency is 100 minus the spread of your move accuracies. It says how even your play was, not how good.</li>
          <li>Average centipawn loss counts your moves that had an alternative. Moves that involve a forced mate have no centipawn value and are left out.</li>
          <li>The biggest swing is the largest change of the expected score by one move of either player. Minus means it went against you.</li>
          <li>Time comes from the clock comments in the PGN and leaves out your first move. A dash means that the game or its review does not have the figure.</li>
        </ul>
      </details>
    </>
  )
}

function EvaluationChart({ a, b }: { a: GameFigures; b: GameFigures }) {
  const shown = ([['a', a], ['b', b]] as const).filter(([, figures]) => figures.review)
  const last = Math.max(0, ...shown.flatMap(([, { review }]) => review!.curve.map((point) => point.ply)))
  if (!shown.length) return <NotEnough>Review at least one of these games to see its evaluation.</NotEnough>
  const lines = shown.map(([key, figures]) => {
    const values: (number | null)[] = Array.from({ length: last + 1 }, () => null)
    const notes: (string | undefined)[] = []
    for (const point of figures.review!.curve) {
      values[point.ply] = point.expected
      notes[point.ply] = `${percent(point.expected)} (${mateText(formatScore(point.score))})`
    }
    return { id: key, name: `Game ${key.toUpperCase()}`, values, notes, color: COLORS[key], dashed: key === 'b' }
  })
  const moves = Math.ceil(last / 2)
  const step = moves > 60 ? 20 : moves > 24 ? 10 : 5
  const labels = (ply: number) =>
    shown
      .map(([, figures]) => figures.review!.curve.find((point) => point.ply === ply)?.label)
      .filter(Boolean)
      .join(' and ')
  return (
    <MoveChart
      label="Expected score for you by move number"
      count={last + 1}
      // Half-move 2n - 1 is White's move n.
      ticks={Array.from({ length: Math.floor(moves / step) }, (_, index) => ({ at: (index + 1) * step * 2 - 1, text: String((index + 1) * step) }))}
      titleAt={(ply) => labels(ply) || 'No move'}
      series={lines}
      max={1}
      yTicks={[0, 0.25, 0.5, 0.75, 1]}
      baseline={0.5}
      format={percent}
      axis="Move number"
      height={270}
      table={
        <DataTable head={['Half-move', ...lines.map((line) => line.name)]}>
          {Array.from({ length: last + 1 }, (_, ply) => (
            <tr key={ply}>
              <td>{ply ? `${Math.ceil(ply / 2)}${ply % 2 ? '. White' : '. Black'}` : 'Start'}</td>
              {lines.map((line) => (
                <td key={line.id}>{line.notes[ply] ?? '–'}</td>
              ))}
            </tr>
          ))}
        </DataTable>
      }
    />
  )
}

/** The score is already seen from the player's side, so "1-0" would name the wrong colour for Black. */
const mateText = (text: string) => (text === '1-0' ? 'you gave mate' : text === '0-1' ? 'you were mated' : text)
