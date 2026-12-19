import { Bot, Flag, FlipVertical2, Grid3x3, Handshake, Plus, ScanSearch, Undo2, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { PositionEditor } from '@/components/board/PositionEditor'
import { MoveSheet } from '@/components/analysis/MoveSheet'
import { Button, ConfirmModal, IconButton, Notice, PageHeader, Segmented } from '@/components/ui'
import { useStore } from '@/contexts/AccountContext'
import { useToast } from '@/contexts/ToastContext'
import { toStoredGame } from '@/features/chess/library'
import { checkFen, opposite, sideToMove, START_FEN } from '@/features/chess/position'
import { lineEnd, ROOT } from '@/features/chess/tree'
import { SearchCancelled } from '@/features/engine/client'
import { engine } from '@/features/engine/service'
import { COMPUTER_LEVELS, computerLevel } from '@/features/engine/strength'
import { loadBook } from '@/features/openings/book'
import {
  agreeDraw,
  allFens,
  checkFlag,
  currentFen,
  makeMove,
  materialLead,
  newGame,
  remaining,
  resign,
  restore,
  takeBack,
  TIME_CONTROLS,
  toTree,
  type PlayConfig,
  type PlayState,
} from '@/features/play/game'
import { useEnginePhase } from '@/hooks/useEngine'
import { useShortcuts } from '@/hooks/useShortcuts'
import type { Side } from '@/types'
import { cx, errorMessage, formatClock } from '@/utils'

const SAVE_KEY = 'foundychess:current-game'
const THINK_MS = 400

function readSaved(): PlayState | null {
  try {
    return restore(localStorage.getItem(SAVE_KEY))
  } catch {
    return null
  }
}

function writeSaved(state: PlayState | null): void {
  try {
    if (state) localStorage.setItem(SAVE_KEY, JSON.stringify(state))
    else localStorage.removeItem(SAVE_KEY)
  } catch {
    // The game still works, it just cannot be resumed after a reload.
  }
}

export default function PlayPage() {
  const [params, setParams] = useSearchParams()
  const fen = params.get('fen')
  const [state, setState] = useState<PlayState | null>(() => (fen ? null : readSaved()))
  // A link with a position must not cost the user a game that is still running.
  const [unfinished, setUnfinished] = useState<PlayState | null>(() => {
    const saved = fen ? readSaved() : null
    return saved && !saved.outcome && saved.moves.length ? saved : null
  })
  const [replacing, setReplacing] = useState<PlayConfig | null>(null)

  useEffect(() => {
    if (state) writeSaved(state)
  }, [state])

  const open = (next: PlayState) => {
    setUnfinished(null)
    setReplacing(null)
    setState(next)
    // Without this, a reload would ask for the position again instead of resuming.
    if (fen) setParams({}, { replace: true })
  }

  if (!state) {
    return (
      <>
        {unfinished && (
          <div className="mb-5">
            <Notice>
              You have an unfinished game.{' '}
              <button type="button" className="link" onClick={() => open(unfinished)}>
                Continue it
              </button>
            </Notice>
          </div>
        )}
        <Setup initialFen={fen} onStart={(config) => (unfinished ? setReplacing(config) : open(newGame(config)))} />
        <ConfirmModal
          open={replacing !== null}
          title="Replace your unfinished game?"
          confirmLabel="Start new game"
          onClose={() => setReplacing(null)}
          onConfirm={() => replacing && open(newGame(replacing))}
        >
          Only one game can be in progress. The unfinished one will not be saved.
        </ConfirmModal>
      </>
    )
  }
  return (
    <Game
      key={state.id}
      state={state}
      setState={setState}
      onLeave={() => {
        writeSaved(null)
        setState(null)
      }}
    />
  )
}

function Setup({ initialFen, onStart }: { initialFen: string | null; onStart: (config: PlayConfig) => void }) {
  const valid = initialFen ? checkFen(initialFen) : null
  const [mode, setMode] = useState<PlayConfig['mode']>('computer')
  const [level, setLevel] = useState(3)
  const [color, setColor] = useState<Side | 'random'>('w')
  const [clock, setClock] = useState(0)
  const [startFen, setStartFen] = useState(valid?.ok ? valid.fen : START_FEN)
  const [editing, setEditing] = useState(false)

  if (editing) {
    return (
      <>
        <PageHeader title="Choose a starting position" intro="Choose a piece, then click squares to place it." />
        <PositionEditor
          initial={startFen}
          submitLabel="Use this position"
          onCancel={() => setEditing(false)}
          onSubmit={(fen) => {
            setStartFen(fen)
            setEditing(false)
          }}
        />
      </>
    )
  }
  const control = TIME_CONTROLS[clock]!
  return (
    <>
      <PageHeader title="Play" intro="Play Stockfish or share the board with someone next to you. Finished games go to your library. They are never rated." />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        <form
          className="panel order-last space-y-6 p-5 lg:order-first"
          onSubmit={(event) => {
            event.preventDefault()
            onStart({
              mode,
              level,
              userSide: color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : color,
              baseMs: control.baseMs,
              incrementMs: control.incrementMs,
              startFen,
            })
          }}
        >
          <Segmented
            label="Opponent"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'computer', label: 'Against the computer' },
              { value: 'local', label: 'Two players' },
            ]}
          />
          {mode === 'computer' && (
            <>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Strength</legend>
                <div className="divide-y divide-line rounded-md border border-line">
                  {COMPUTER_LEVELS.map((item) => (
                    <label
                      key={item.id}
                      className={cx('flex cursor-pointer items-center gap-3 px-3 py-2 has-focus-visible:outline-2 has-focus-visible:outline-accent', item.id === level ? 'bg-raised' : 'hover:bg-raised/50')}
                    >
                      <input type="radio" name="level" className="size-4 accent-accent" checked={item.id === level} onChange={() => setLevel(item.id)} />
                      <span className="w-28 shrink-0 text-sm font-semibold">{item.name}</span>
                      <span className="text-[0.8125rem] text-muted">{item.description}</span>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-[0.8125rem] text-faint">Levels are ordered by strength. They have not been measured against rated players, so no rating is given.</p>
              </fieldset>
              <div>
                <p className="mb-2 text-sm font-medium">Your side</p>
                <Segmented<Side | 'random'>
                  label="Your side"
                  value={color}
                  onChange={setColor}
                  options={[
                    { value: 'w', label: 'White' },
                    { value: 'b', label: 'Black' },
                    { value: 'random', label: 'Random' },
                  ]}
                />
              </div>
            </>
          )}
          <div>
            <p className="mb-2 text-sm font-medium">Clock</p>
            <Segmented label="Clock" value={clock} onChange={setClock} options={TIME_CONTROLS.map((item, value) => ({ value, label: item.label }))} className="flex-wrap" />
          </div>
          <Button type="submit" variant="primary" className="w-full" icon={mode === 'computer' ? Bot : Users}>
            Start game
          </Button>
        </form>
        <div>
          {valid && !valid.ok && (
            <div className="mb-3">
              <Notice tone="error">{valid.error}</Notice>
            </div>
          )}
          <ChessBoard fen={startFen} orientation={mode === 'computer' && color === 'b' ? 'b' : 'w'} label="Starting position" />
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-muted">{startFen === START_FEN ? 'Standard starting position' : 'Custom position'}</span>
            <div className="flex gap-2">
              {startFen !== START_FEN && (
                <Button size="sm" variant="ghost" onClick={() => setStartFen(START_FEN)}>
                  Reset
                </Button>
              )}
              <Button size="sm" icon={Grid3x3} onClick={() => setEditing(true)}>
                Custom position
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

function Game({ state, setState, onLeave }: { state: PlayState; setState: React.Dispatch<React.SetStateAction<PlayState | null>>; onLeave: () => void }) {
  const store = useStore()
  const notify = useToast()
  const navigate = useNavigate()
  const phase = useEnginePhase()
  const { config, outcome } = state
  const computer = config.mode === 'computer'
  const level = computerLevel(config.level)
  const fen = currentFen(state)
  const turn = sideToMove(fen)
  const [orientation, setOrientation] = useState<Side>(computer ? config.userSide : 'w')
  const [viewing, setViewing] = useState<number | null>(null)
  const [confirm, setConfirm] = useState<'resign' | 'new' | null>(null)
  const [engineError, setEngineError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [saveFailed, setSaveFailed] = useState(false)
  const saving = useRef<string | null>(null)
  const computerToMove = computer && !outcome && turn !== config.userSide

  const tree = useMemo(() => toTree(state, `Stockfish (${level.name})`), [level.name, state])
  const end = lineEnd(tree, ROOT)
  const shown = viewing ?? end
  const shownNode = tree.nodes[shown] ?? tree.nodes[end]!
  const live = shownNode.id === end

  const play = useCallback(
    (move: string): boolean => {
      const next = makeMove(state, move)
      if (!next) return false
      setState(next)
      setViewing(null)
      return next.moves.length > state.moves.length
    },
    [setState, state],
  )

  // Computer replies. Depending on the position, not the state object, keeps clock
  // updates from restarting the search.
  const request = level.request
  useEffect(() => {
    if (!computerToMove) return
    const controller = new AbortController()
    const started = performance.now()
    setEngineError(null)
    engine
      .search({ fen, ...request }, undefined, controller.signal)
      .then(async (result) => {
        await new Promise((resolve) => setTimeout(resolve, Math.max(0, THINK_MS - (performance.now() - started))))
        if (controller.signal.aborted || !result.bestMove) return
        setState((current) => (current && currentFen(current) === fen ? (makeMove(current, result.bestMove!) ?? current) : current))
      })
      .catch((error: unknown) => {
        if (!(error instanceof SearchCancelled)) setEngineError(errorMessage(error))
      })
    return () => controller.abort()
  }, [attempt, computerToMove, fen, request, setState])

  // Finished games are saved exactly once. Saving again would undo later edits or a deletion.
  useEffect(() => {
    if (!outcome || state.moves.length < 2 || state.saved || saving.current === state.id) return
    saving.current = state.id
    void (async () => {
      const book = await loadBook().catch(() => null)
      const game = toStoredGame(tree, {
        source: config.mode,
        id: state.id,
        userSide: computer ? config.userSide : null,
        opening: config.startFen === START_FEN ? book?.classify(allFens(state)) : null,
      })
      game.playedAt = state.startedAt
      await store.put('games', game)
      // Written directly as well, because the user may have left this page by now.
      if (readSaved()?.id === state.id) writeSaved({ ...state, saved: true })
      setState((current) => (current?.id === state.id ? { ...current, saved: true } : current))
    })().catch(() => {
      setSaveFailed(true)
      notify('The game could not be saved on this device.', { tone: 'error' })
    })
  }, [computer, config, notify, outcome, setState, state, store, tree])

  const userToResign = computer ? config.userSide : turn
  const canTakeBack = state.moves.length >= (computer && turn === config.userSide ? 2 : 1) && config.baseMs === 0 && !outcome

  const line = useMemo(() => {
    const ids: number[] = [ROOT]
    for (let id = tree.nodes[ROOT]!.children[0]; id !== undefined; id = tree.nodes[id]!.children[0]) ids.push(id)
    return ids
  }, [tree])
  const step = (delta: number) => {
    const next = line[Math.min(line.length - 1, Math.max(0, line.indexOf(shownNode.id) + delta))]!
    setViewing(next === end ? null : next)
  }
  useShortcuts({ ArrowLeft: () => step(-1), ArrowRight: () => step(1), f: () => setOrientation(opposite) })

  const flag = useCallback(() => setState((current) => current && checkFlag(current)), [setState])
  const row = (side: Side) => (
    <PlayerBar
      state={state}
      side={side}
      name={tree.headers[side === 'w' ? 'White' : 'Black']!}
      thinking={computerToMove && side !== config.userSide ? (phase === 'loading' ? 'Loading engine…' : 'Thinking…') : null}
      onFlag={flag}
    />
  )

  return (
    <>
      <PageHeader
        title={computer ? `Against ${level.name}` : 'Two players'}
        actions={
          <Button icon={Plus} onClick={() => (outcome || !state.moves.length ? onLeave() : setConfirm('new'))}>
            New game
          </Button>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,23rem)]">
        <div className="mx-auto w-full min-w-0 lg:max-w-[calc(100dvh-12rem)]">
          {row(opposite(orientation))}
          <ChessBoard
            fen={shownNode.fen}
            orientation={orientation}
            movable={outcome || !live ? null : computer ? config.userSide : 'both'}
            onMove={play}
            lastMove={shownNode.uci ? { from: shownNode.uci.slice(0, 2), to: shownNode.uci.slice(2, 4) } : null}
          />
          {row(orientation)}
          <MoveInput onMove={play} disabled={Boolean(outcome) || computerToMove || !live} className="mt-2" />
        </div>
        <div className="panel flex min-h-72 flex-col overflow-hidden lg:h-[calc(100dvh-10rem)]">
          {outcome && (
            <div className="border-b border-line p-4" role="status" data-testid="game-over">
              <p className="display text-2xl">{outcome.result === '1/2-1/2' ? '½–½' : outcome.result.replace('-', '–')}</p>
              <p className="mt-1">{outcome.text}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="primary" icon={ScanSearch} disabled={!state.saved} onClick={() => void navigate(`/analysis?game=${encodeURIComponent(state.id)}&review`)}>
                  Review game
                </Button>
                <Button onClick={() => setState(newGame({ ...config, userSide: computer ? opposite(config.userSide) : config.userSide }))}>Rematch</Button>
              </div>
              <p className="mt-2 text-[0.8125rem] text-muted">{state.saved ? 'Saved to your library.' : state.moves.length < 2 ? 'Too short to save.' : saveFailed ? 'Not saved. Copy the moves before you leave this page.' : 'Saving…'}</p>
            </div>
          )}
          {engineError && (
            <div className="p-3">
              <Notice tone="error" action={<Button size="sm" onClick={() => setAttempt((value) => value + 1)}>Retry</Button>}>
                {engineError}
              </Notice>
            </div>
          )}
          <MoveSheet tree={tree} current={shownNode.id} onSelect={(id) => setViewing(id === end ? null : id)} emptyText={computerToMove ? 'The computer opens the game.' : 'Make the first move.'} />
          {!live && (
            <div className="border-t border-line p-2">
              <Button size="sm" className="w-full" onClick={() => setViewing(null)}>
                Back to the current position
              </Button>
            </div>
          )}
          <div className="flex items-center gap-1 border-t border-line p-2">
            <Button size="sm" variant="ghost" icon={Undo2} disabled={!canTakeBack} title={config.baseMs ? 'Not available in timed games' : undefined} onClick={() => setState(takeBack(state))}>
              Take back
            </Button>
            {!computer && (
              <Button size="sm" variant="ghost" icon={Handshake} disabled={Boolean(outcome) || state.moves.length < 2} onClick={() => setState(agreeDraw(state))}>
                Agree a draw
              </Button>
            )}
            <Button size="sm" variant="ghost" icon={Flag} disabled={Boolean(outcome) || !state.moves.length} onClick={() => setConfirm('resign')}>
              Resign
            </Button>
            <IconButton label="Flip board" icon={FlipVertical2} onClick={() => setOrientation(opposite)} className="ml-auto" />
          </div>
        </div>
      </div>
      <ConfirmModal open={confirm === 'resign'} title="Resign this game?" confirmLabel="Resign" onClose={() => setConfirm(null)} onConfirm={() => setState(resign(state, userToResign))}>
        {computer ? 'The computer will be recorded as the winner.' : `${userToResign === 'w' ? 'Black' : 'White'} will be recorded as the winner.`}
      </ConfirmModal>
      <ConfirmModal open={confirm === 'new'} title="Leave this game?" confirmLabel="Discard game" onClose={() => setConfirm(null)} onConfirm={onLeave}>
        The game is not finished, so it will not be saved.
      </ConfirmModal>
    </>
  )
}

function PlayerBar({ state, side, name, thinking, onFlag }: { state: PlayState; side: Side; name: string; thinking: string | null; onFlag: () => void }) {
  const timed = state.config.baseMs > 0
  const active = !state.outcome && sideToMove(currentFen(state)) === side
  const running = timed && active && state.turnSince !== null
  const [, repaint] = useState(0)
  const flagged = useRef(onFlag)
  flagged.current = onFlag
  const left = remaining(state, side)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      repaint((value) => value + 1)
      if (remaining(state, side) <= 0) flagged.current()
    }, 100)
    return () => clearInterval(timer)
  }, [running, side, state])
  const lead = materialLead(state, side)
  return (
    <div className="flex h-11 items-center gap-2.5">
      <span aria-hidden className={cx('size-2.5 rounded-full border', active ? 'border-accent bg-accent' : 'border-line-strong')} />
      <span className="truncate text-sm font-semibold">{name}</span>
      {lead > 0 && <span className="font-mono text-[0.8125rem] text-muted">+{lead}</span>}
      {thinking && <span className="text-[0.8125rem] text-muted">{thinking}</span>}
      {timed && (
        <span
          role="timer"
          aria-label={`${side === 'w' ? 'White' : 'Black'} clock`}
          className={cx('ml-auto rounded-md px-2.5 py-1 font-mono text-lg font-semibold', active ? 'bg-raised text-text' : 'text-muted', running && left < 20_000 && 'text-blunder')}
        >
          {formatClock(left)}
        </span>
      )}
    </div>
  )
}
