import { capturedPieces } from '@/features/chess/material'
import { Cpu, Flag, FlipVertical2, Handshake, Plus, ScanSearch, Swords, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { PlayerStrip } from '@/components/board/PlayerStrip'
import { SlimHeader } from '@/components/board/SlimHeader'
import { MoveSheet } from '@/components/analysis/MoveSheet'
import { TOUCH } from '@/components/layout/touch'
import { Setup } from '@/components/play/Setup'
import { EmptyArt } from '@/components/ui/ChessArt'
import { Button, ConfirmModal, IconButton, IconTile, Notice } from '@/components/ui'
import { useStore } from '@/contexts/AccountContext'
import { useToast } from '@/contexts/ToastContext'
import { toStoredGame } from '@/features/chess/library'
import { opposite, sideToMove, START_FEN } from '@/features/chess/position'
import { lineEnd, ROOT } from '@/features/chess/tree'
import { SearchCancelled } from '@/features/engine/client'
import { engine } from '@/features/engine/service'
import { computerLevel } from '@/features/engine/strength'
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
  toTree,
  type PlayConfig,
  type PlayState,
} from '@/features/play/game'
import { useBook } from '@/hooks/useBook'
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
              <button type="button" className="link min-h-[44px] px-1" onClick={() => open(unfinished)}>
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
  const { book } = useBook()
  const opening = useMemo(() => (book && config.startFen === START_FEN ? book.classify(allFens(state)) : null), [book, config.startFen, state])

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

  // The setup form is long on phones. A new game starts at the board.
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [])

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

  const result = outcome ? (outcome.result === '1/2-1/2' ? '½–½' : outcome.result.replace('-', '–')) : null
  return (
    <>
      <SlimHeader
        title={computer ? `Against ${level.name}` : 'Two players'}
        icon={Swords}
        hue="play"
        subtitle={config.baseMs ? `Clock ${config.baseMs / 60_000} min${config.incrementMs ? `, +${config.incrementMs / 1000} s` : ''}` : 'No clock'}
        actions={
          <Button icon={Plus} onClick={() => (outcome || !state.moves.length ? onLeave() : setConfirm('new'))}>
            New game
          </Button>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]">
        <div className="mx-auto w-full min-w-0 md:max-w-xl lg:max-w-[calc(100dvh-15rem)]">
          {row(opposite(orientation))}
          <ChessBoard
            fen={shownNode.fen}
            orientation={orientation}
            movable={outcome || !live ? null : computer ? config.userSide : 'both'}
            onMove={play}
            lastMove={shownNode.uci ? { from: shownNode.uci.slice(0, 2), to: shownNode.uci.slice(2, 4) } : null}
          />
          {row(orientation)}
          <MoveInput onMove={play} disabled={Boolean(outcome) || computerToMove || !live} className="mt-2 max-lg:[&_input]:min-h-[44px]" />
        </div>
        <div className="panel flex min-h-72 flex-col overflow-hidden lg:sticky lg:top-6 lg:h-[calc(100dvh-8rem)]">
          {outcome ? (
            <div className="border-b border-line p-4" role="status" data-testid="game-over">
              <p className="eyebrow">Game over</p>
              <p className="stat-num mt-1 text-[1.75rem]">{result}</p>
              <p className="mt-1.5">{outcome.text}</p>
              <div className={cx('mt-3 flex flex-wrap gap-2', TOUCH)}>
                <Button variant="primary" icon={ScanSearch} disabled={!state.saved} onClick={() => void navigate(`/analysis?game=${encodeURIComponent(state.id)}&review`)}>
                  Review game
                </Button>
                <Button onClick={() => setState(newGame({ ...config, userSide: computer ? opposite(config.userSide) : config.userSide }))}>Rematch</Button>
              </div>
              <p className="mt-2 text-[0.8125rem] text-muted">{state.saved ? 'Saved to your library.' : state.moves.length < 2 ? 'Too short to save.' : saveFailed ? 'Not saved. Copy the moves before you leave this page.' : 'Saving…'}</p>
            </div>
          ) : (
            computer && (
              <div className="flex items-center gap-3 border-b border-line p-3">
                <IconTile icon={Cpu} hue="neutral" />
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="truncate text-sm font-semibold">{level.name}</p>
                  <p className="truncate text-[0.75rem] text-muted">{level.description}</p>
                </div>
              </div>
            )
          )}
          {engineError && (
            <div className="p-3">
              <Notice tone="error" action={<Button size="sm" onClick={() => setAttempt((value) => value + 1)}>Retry</Button>}>
                {engineError}
              </Notice>
            </div>
          )}
          {opening && (
            <p className="border-b border-line px-3 py-2 text-sm">
              <span className="mr-2 font-mono text-[0.8125rem] text-muted">{opening.eco}</span>
              {opening.name}
            </p>
          )}
          <MoveSheet
            tree={tree}
            current={shownNode.id}
            onSelect={(id) => setViewing(id === end ? null : id)}
            emptyText={
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                <EmptyArt kind="games" className="h-24" />
                <p className="display text-lg">{computerToMove ? 'The computer opens' : 'Make the first move'}</p>
                <p className="max-w-xs text-sm text-muted">Moves appear here as you play. Click one to look back, then return to the current position.</p>
              </div>
            }
          />
          {!live && (
            <div className={cx('border-t border-line p-2', TOUCH)}>
              <Button size="sm" className="w-full" onClick={() => setViewing(null)}>
                Back to the current position
              </Button>
            </div>
          )}
          <div className={cx('flex flex-wrap items-center gap-1 border-t border-line bg-raised/40 p-2 max-sm:[&_button]:px-2', TOUCH)}>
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
    <PlayerStrip
      name={name}
      side={side}
      active={active}
      captured={capturedPieces(allFens(state))[side]}
      advantage={Math.max(0, lead)}
      sub={thinking ?? (state.config.mode === 'computer' && side === state.config.userSide && name !== 'You' ? 'You' : undefined)}
    >
      {timed && (
        <span
          role="timer"
          aria-label={`${side === 'w' ? 'White' : 'Black'} clock`}
          className={cx(
            'rounded-md px-3 py-1 font-mono text-lg font-semibold',
            active ? 'bg-accent text-on-accent' : 'bg-well text-muted',
            running && left < 20_000 && 'bg-blunder text-white',
          )}
        >
          {formatClock(left)}
        </span>
      )}
    </PlayerStrip>
  )
}
