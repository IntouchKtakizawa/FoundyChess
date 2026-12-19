import { CalendarDays, CircleCheck, CircleX, RotateCcw, Shuffle } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PuzzleBoard } from '@/components/board/PuzzleBoard'
import { Button, Loading, Notice, PageHeader, Section, Select, Skeleton } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { PUZZLE_THEMES, puzzleLibrary, themeLabel, type PuzzleData } from '@/features/puzzles/data'
import { puzzleProgress, puzzlesToRetry } from '@/features/puzzles/level'
import { usePuzzleRecorder } from '@/hooks/usePuzzleRecorder'
import type { PuzzleAttempt } from '@/types'
import { clamp, cx, dayKey, errorMessage, formatDate, plural } from '@/utils'

type Mode = PuzzleAttempt['mode']
const DIFFICULTY = [
  { value: -300, label: 'Easier' },
  { value: 0, label: 'At my level' },
  { value: 300, label: 'Harder' },
]

export default function PuzzlesPage() {
  const [params, setParams] = useSearchParams()
  const attempts = useCollection('attempts')
  const theme = PUZZLE_THEMES.some((item) => item.id === params.get('theme')) ? params.get('theme') : null
  const requested = params.get('mode')
  const mode: Mode = requested === 'daily' || requested === 'retry' ? requested : theme ? 'theme' : 'random'
  const [offset, setOffset] = useState(0)
  const [puzzle, setPuzzle] = useState<PuzzleData | null>(null)
  const [empty, setEmpty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  const [change, setChange] = useState<{ before: number; after: number; rated: boolean } | null>(null)
  const record = usePuzzleRecorder()
  const progress = useMemo(() => puzzleProgress(attempts ?? []), [attempts])
  const retry = useMemo(() => puzzlesToRetry(attempts ?? []), [attempts])
  const latest = useRef({ progress, retry })
  useEffect(() => {
    latest.current = { progress, retry }
  })
  const ready = attempts !== undefined

  // Loads when the mode changes or the user asks for the next one, not after each attempt.
  useEffect(() => {
    if (!ready) return
    let live = true
    setPuzzle(null)
    setChange(null)
    setEmpty(false)
    setError(null)
    const { progress: current, retry: failed } = latest.current
    const load = async () => {
      if (mode === 'daily') return puzzleLibrary.daily()
      if (mode === 'retry') return failed[0] ? puzzleLibrary.find(failed[0].puzzleId, failed[0].puzzleRating) : null
      return puzzleLibrary.pick({ target: clamp(current.level + offset, 400, 2900), theme, seen: current.seen })
    }
    load().then(
      (found) => {
        if (!live) return
        setPuzzle(found)
        setEmpty(!found)
      },
      (reason: unknown) => live && setError(errorMessage(reason)),
    )
    return () => {
      live = false
    }
  }, [mode, offset, ready, round, theme])

  const onResult = useCallback(
    (result: { solved: boolean; usedHint: boolean }) => {
      if (puzzle) void record(puzzle, mode, result).then(setChange)
    },
    [mode, puzzle, record],
  )

  if (!attempts) return <Loading />
  const choose = (next: Record<string, string>) => setParams(next)
  const dailyDone = attempts.some((attempt) => attempt.mode === 'daily' && dayKey(attempt.attemptedAt) === dayKey())

  return (
    <>
      <PageHeader
        title={mode === 'daily' ? 'Daily puzzle' : mode === 'retry' ? 'Retry failed puzzles' : theme ? themeLabel(theme) : 'Puzzles'}
        intro={theme ? PUZZLE_THEMES.find((item) => item.id === theme)!.description : undefined}
      />
      <div className="mb-5 flex flex-wrap items-end gap-2">
        <Button icon={Shuffle} aria-pressed={mode === 'random'} className={mode === 'random' ? 'border-accent!' : ''} onClick={() => choose({})}>
          Random
        </Button>
        <Button icon={CalendarDays} aria-pressed={mode === 'daily'} className={mode === 'daily' ? 'border-accent!' : ''} onClick={() => choose({ mode: 'daily' })}>
          Daily{dailyDone ? ', done' : ''}
        </Button>
        <Button icon={RotateCcw} aria-pressed={mode === 'retry'} className={mode === 'retry' ? 'border-accent!' : ''} disabled={!retry.length && mode !== 'retry'} onClick={() => choose({ mode: 'retry' })}>
          Retry failed{retry.length ? ` (${retry.length})` : ''}
        </Button>
        <Select label="Theme" hideLabel value={theme ?? ''} onChange={(event) => choose(event.target.value ? { theme: event.target.value } : {})}>
          <option value="">All themes</option>
          {PUZZLE_THEMES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </Select>
        {(mode === 'random' || mode === 'theme') && (
          <Select label="Difficulty" hideLabel value={offset} onChange={(event) => setOffset(Number(event.target.value))}>
            {DIFFICULTY.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
        )}
      </div>

      {error && (
        <Notice tone="error" action={<Button size="sm" onClick={() => setRound((value) => value + 1)}>Retry</Button>}>
          {error}
        </Notice>
      )}
      {empty && (
        <Notice>{mode === 'retry' ? 'You have no failed puzzles left to retry.' : 'You have seen every puzzle with this theme. Choose another theme or retry failed puzzles.'}</Notice>
      )}
      {!puzzle && !error && !empty && (
        <div role="status" className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,23rem)]">
          <span className="sr-only">Loading puzzle</span>
          <Skeleton className="mx-auto aspect-square w-full lg:max-w-[calc(100dvh-11rem)]" />
          <Skeleton className="h-36" />
        </div>
      )}
      {puzzle && (
        <PuzzleBoard
          key={`${puzzle.id}-${round}`}
          puzzle={puzzle}
          onResult={onResult}
          onNext={() => (mode === 'daily' ? choose({}) : setRound((value) => value + 1))}
          nextLabel={mode === 'daily' ? 'More puzzles' : 'Next puzzle'}
          aside={
            <>
              <div className="panel grid grid-cols-3 divide-x divide-line text-center" data-testid="puzzle-progress">
                <Figure label="Puzzle level" value={String(progress.level)} note={change?.rated ? signed(change.after - change.before) : undefined} />
                <Figure label="Streak" value={String(progress.streak)} note={progress.bestStreak ? `best ${progress.bestStreak}` : undefined} />
                <Figure label="Daily streak" value={String(progress.dailyStreak)} />
              </div>
              <p className="text-[0.8125rem] text-faint">
                Puzzle level is a FoundyChess practice number, not an official rating. It moves on the first try at each puzzle, and a hint halves the credit.
              </p>
              <History attempts={attempts} />
            </>
          }
        />
      )}
    </>
  )
}

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : 'no change')

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="px-2 py-3">
      <p className="display text-xl">{value}</p>
      <p className="text-[0.75rem] text-muted">{label}</p>
      {note && <p className="text-[0.75rem] font-medium text-accent-text">{note}</p>}
    </div>
  )
}

function History({ attempts }: { attempts: readonly PuzzleAttempt[] }) {
  const recent = useMemo(() => [...attempts].sort((a, b) => b.attemptedAt - a.attemptedAt).slice(0, 8), [attempts])
  if (!recent.length) return null
  return (
    <Section title={`History, ${plural(attempts.length, 'attempt')}`}>
      <ul className="panel divide-y divide-line text-sm">
        {recent.map((attempt) => (
          <li key={attempt.id} className="flex items-center gap-2.5 px-3 py-2">
            {attempt.solved ? <CircleCheck size={16} className="text-best" aria-label="Solved" /> : <CircleX size={16} className="text-blunder" aria-label="Failed" />}
            <span className="font-mono">{attempt.puzzleRating}</span>
            <span className={cx('min-w-0 flex-1 truncate text-muted')}>
              {PUZZLE_THEMES.filter((theme) => attempt.themes.includes(theme.id))
                .map((theme) => theme.label)
                .join(', ') || 'Tactics'}
            </span>
            <span className="text-[0.75rem] text-faint">{formatDate(attempt.attemptedAt)}</span>
          </li>
        ))}
      </ul>
    </Section>
  )
}
