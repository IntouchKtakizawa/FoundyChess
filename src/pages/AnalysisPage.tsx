import { Copy, FolderOpen, Grid3x3, ListOrdered, Save, ScanSearch, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { EnginePanel } from '@/components/analysis/EnginePanel'
import { EvalBar } from '@/components/analysis/EvalBar'
import { GameTrace } from '@/components/analysis/GameTrace'
import { addLine, branchPoint, moveTimes } from '@/components/analysis/lines'
import { keyMoments, NO_FILTER, stepMoment, type MomentFilter } from '@/components/analysis/moments'
import { MoveCommentary } from '@/components/analysis/MoveCommentary'
import { MoveSheet } from '@/components/analysis/MoveSheet'
import { OpenDialog } from '@/components/analysis/OpenDialog'
import { canRetry, judgeAttempt, type Trial } from '@/components/analysis/retry'
import { ReviewNav, TrialCard } from '@/components/analysis/ReviewNav'
import { ReviewPanel } from '@/components/analysis/ReviewPanel'
import { ShortcutsDialog } from '@/components/analysis/ShortcutsDialog'
import { AnalysisWelcome } from '@/components/analysis/Welcome'
import { BoardControls } from '@/components/board/BoardControls'
import { ChessBoard, type BoardArrow } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { PlayerStrip } from '@/components/board/PlayerStrip'
import { SlimHeader } from '@/components/board/SlimHeader'
import { PositionEditor } from '@/components/board/PositionEditor'
import { Badge, Button, ConfirmModal, IconButton, Notice, PageHeader, Select } from '@/components/ui'
import { useCollection, useStore } from '@/contexts/AccountContext'
import { useSettings } from '@/contexts/SettingsContext'
import { useToast } from '@/contexts/ToastContext'
import { moveLabel } from '@/features/analysis/commentary'
import { displayKind, type DisplayKind } from '@/features/analysis/display'
import { METHOD_VERSION } from '@/features/analysis/method'
import { formatTimeControl, toStoredGame } from '@/features/chess/library'
import { capturedPieces, materialLead } from '@/features/chess/material'
import { parsePgn, toPgn } from '@/features/chess/pgn'
import { annotatedPgn, downloadText, pgnFileName } from '@/features/games/export'
import { checkFen, ENDING_TEXT, isClaimable, numberedLine, positionStatus, sideToMove } from '@/features/chess/position'
import { createTree, isMainline, mainline, pathTo, ROOT, type GameTree } from '@/features/chess/tree'
import type { CoachFacts } from '@/features/coach/types'
import { expectedFor } from '@/features/engine/score'
import { deviceProfile } from '@/features/engine/device'
import { useAnalysis } from '@/hooks/useAnalysis'
import { useBook } from '@/hooks/useBook'
import { useBrilliantBurst } from '@/hooks/useBrilliantBurst'
import { useGameTree } from '@/hooks/useGameTree'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { useReview } from '@/hooks/useReview'
import { useShortcuts } from '@/hooks/useShortcuts'
import type { Score, Side, StoredGame, StoredReview } from '@/types'
import { cx, errorMessage, formatDate } from '@/utils'

const JUDGE_DEPTH = deviceProfile().judgeDepth
const TEXT_ACTION = 'rounded text-[0.8125rem] pointer-coarse:min-h-11 text-muted underline decoration-line-strong underline-offset-4 hover:text-text'

/** A stored review only fits the moves it was made for. */
const fits = (review: StoredReview, line: readonly { uci: string }[]) =>
  review.moves.length === line.length - 1 && review.moves.every((move, index) => move.uci === line[index + 1]!.uci)

export default function AnalysisPage() {
  const [params, setParams] = useSearchParams()
  const store = useStore()
  const notify = useToast()
  const { settings, update: updateSettings } = useSettings()
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const game = useGameTree()
  const { load, go } = game
  const { book } = useBook()
  const review = useReview()
  const [gameId, setGameId] = useState<string | null>(null)
  const engineOn = settings.engineOn
  const setEngineOn = (value: boolean) => updateSettings({ engineOn: value })
  /** Counts opened games, so that the evaluation of one is never carried over to the next. */
  const [opens, setOpens] = useState(0)
  const [orientation, setOrientation] = useState<Side>('w')
  const [tab, setTab] = useState<'moves' | 'review'>('moves')
  const [opening, setOpening] = useState(false)
  const [editing, setEditing] = useState(false)
  const [help, setHelp] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [filter, setFilter] = useState<MomentFilter>(NO_FILTER)
  const [trial, setTrial] = useState<Trial | null>(null)
  /** The game on the board now, for work that ends later. */
  const shown = useRef(gameId)
  useEffect(() => void (shown.current = gameId), [gameId])
  const [replacing, setReplacing] = useState<'save' | 'review' | null>(null)

  const stored = games?.find((item) => item.id === gameId) ?? null
  const storedReview = reviews?.find((item) => item.gameId === gameId) ?? null

  const openTree = useCallback(
    (tree: GameTree, id: string | null, side: Side = 'w', at?: number) => {
      load(tree, at)
      setOpens((value) => value + 1)
      setGameId(id)
      setOrientation(side)
      setLoadError(null)
      setFilter(NO_FILTER)
      setTrial(null)
    },
    [load],
  )

  // ?game=<id>, with &ply=<half-moves> for one position of it, or ?fen=<fen> opens something once; later edits belong to the user.
  const wanted = params.get('game')
  const wantedFen = params.get('fen')
  const opened = useRef<string | null>(null)
  useEffect(() => {
    const key = `${wanted}|${wantedFen}|${params.get('ply')}`
    if (opened.current === key || (wanted && !(games && reviews))) return
    opened.current = key
    if (wanted) {
      const found = games!.find((item) => item.id === wanted)
      if (!found) return setLoadError('This game is not in your library on this device.')
      try {
        const tree = parsePgn(found.pgn)
        openTree(tree, found.id, found.userSide ?? 'w', mainline(tree)[Number(params.get('ply'))]?.id)
        setTab(reviews?.some((item) => item.gameId === found.id) || params.has('review') ? 'review' : 'moves')
      } catch (error) {
        setLoadError(errorMessage(error))
      }
    } else if (wantedFen) {
      const check = checkFen(wantedFen)
      if (check.ok) openTree(createTree(check.fen), null, sideToMove(check.fen))
      else setLoadError(check.error)
    }
  }, [games, openTree, params, reviews, wanted, wantedFen])

  const line = useMemo(() => mainline(game.tree), [game.tree])
  const activeReview = useMemo(() => (storedReview && fits(storedReview, line) ? storedReview : null), [line, storedReview])
  const onMainline = useMemo(() => isMainline(game.tree, game.current), [game.current, game.tree])
  const ply = line.findIndex((node) => node.id === game.current)
  const reviewed = activeReview && onMainline && ply > 0 ? activeReview.moves[ply - 1]! : null
  const status = useMemo(() => positionStatus(game.fens), [game.fens])
  // A draw that must be claimed does not stop the analysis: many games went on from there.
  const ended = status.over && !isClaimable(status)
  // Another game may have been opened meanwhile. Its board has nothing to do with the running review.
  const progress = review.work && review.work.gameId === gameId ? review.work.progress : null
  const reviewing = progress !== null
  const inBook = useMemo(() => (book ? (fen: string) => book.has(fen) : null), [book])
  // Results of an older method would contradict the live classes, so they only fill in while the engine is off.
  const currentMethod = activeReview?.methodVersion === METHOD_VERSION
  const saved = useMemo(
    () => (reviewed && (currentMethod || !engineOn) ? { ...reviewed, classification: displayKind(reviewed) } : null),
    [currentMethod, engineOn, reviewed],
  )
  const analysis = useAnalysis(
    {
      path: game.path,
      game: opens,
      review: saved,
      known: reviewed?.score ?? (activeReview && ply === 0 ? activeReview.startScore : null),
      inBook,
    },
    {
      enabled: engineOn && !reviewing,
      depth: settings.engineDepth,
      seconds: settings.engineSeconds,
      lines: settings.engineLines,
      hash: settings.engineHash,
      judgeDepth: JUDGE_DEPTH,
    },
  )
  const { session, revision, move: judged, commentary, bestMove, status: analysisStatus } = analysis

  const still = useReducedMotion()
  const celebrate = settings.celebrationEffects && !still
  // A live class may still change while Stockfish goes deeper, so only a settled one is celebrated.
  const settled = saved !== null || !['searching', 'refining'].includes(analysisStatus)
  const brilliant = judged?.classification === 'brilliant' && settled
  const burst = useBrilliantBurst(brilliant ? `${gameId ?? 'board'}:${judged.fenBefore}:${judged.uci}` : null, celebrate)

  const classes = useMemo(() => {
    const map = new Map<number, DisplayKind>()
    if (revision) {
      for (const node of Object.values(game.tree.nodes)) {
        const kind = session.classOf(pathTo(game.tree, node.id))
        if (kind) map.set(node.id, kind)
      }
    }
    activeReview?.moves.forEach((move, index) => {
      const { id } = line[index + 1]!
      if (currentMethod || !map.has(id)) map.set(id, displayKind(move))
    })
    return map
  }, [activeReview, currentMethod, game.tree, line, revision, session])

  const scores = useMemo(() => {
    const map = new Map<number, Score>()
    activeReview?.moves.forEach((move, index) => move.score && map.set(line[index + 1]!.id, move.score))
    return map
  }, [activeReview, line])
  const timeControl = stored?.timeControl ?? game.tree.headers.TimeControl
  const times = useMemo(() => moveTimes(line, timeControl), [line, timeControl])
  const timesByMove = useMemo(() => line.slice(1).map((node) => times.get(node.id)), [line, times])

  const moments = useMemo(() => (activeReview ? keyMoments(activeReview, filter) : []), [activeReview, filter])
  // Inside a variation, "next" and "previous" count from the move it branches off.
  const branch = onMainline ? game.current : branchPoint(game.tree, game.current)
  const branchPly = onMainline ? ply : line.findIndex((node) => node.id === branch)
  const goPly = (index: number) => go(line[index]?.id ?? ROOT)
  const stepKey = (direction: 1 | -1) => {
    const to = stepMoment(moments, branchPly, direction)
    if (to !== null) goPly(to)
  }

  // An exercise is over as soon as the board shows anything but its position or the attempt.
  const atTrial = trial !== null && (game.current === trial.before || game.current === trial.attempt?.id)
  if (trial && !atTrial) setTrial(null)
  const exercise = trial && atTrial ? (game.current === trial.before ? { ...trial, attempt: null } : trial) : null
  const verdict = exercise ? judgeAttempt(exercise, judged, analysis.fen === game.node.fen ? analysisStatus : 'searching') : null
  const concealed = exercise !== null && verdict?.state !== 'best' && verdict?.state !== 'sound'

  const { play, playLine, remove } = game
  const onPlay = useCallback(
    (move: string): boolean => {
      if (exercise?.attempt) return false
      if (exercise) {
        const added = addLine(game.tree, exercise.before, [move])
        const id = added.ids[0]
        if (id === undefined) return false
        const { uci, san } = added.tree.nodes[id]!
        setTrial({ ...exercise, attempt: { id, uci, san, created: added.tree !== game.tree } })
      }
      return play(move)
    },
    [exercise, game.tree, play],
  )
  /** Failed attempts are not worth keeping in the game. */
  const dropAttempt = () => {
    if (exercise?.attempt?.created && concealed) remove(exercise.attempt.id)
  }
  /** On a phone the buttons of the review are below the board, and the answer appears on the board. */
  const showBoard = () => document.querySelector('.analysis-board')?.scrollIntoView({ block: 'nearest' })
  const showBetter = (index: number) => {
    const better = activeReview?.moves[index - 1]
    const from = line[index - 1]
    if (!better?.bestUci || !from) return
    playLine(better.bestLine.length ? better.bestLine : [better.bestUci], { from: from.id, land: 1 })
    showBoard()
  }
  const startTrial = () => {
    if (!reviewed || !canRetry(reviewed) || reviewing) return
    setTrial({ move: reviewed, before: line[ply - 1]!.id, attempt: null })
    go(line[ply - 1]!.id)
    showBoard()
  }

  const showBest = engineOn && bestMove !== null && exercise === null
  const arrows = useMemo<BoardArrow[]>(() => {
    if (!settings.showBestMove || exercise) return []
    // The board's own arrow colour marks the live best move.
    if (showBest) return [{ from: bestMove!.uci.slice(0, 2), to: bestMove!.uci.slice(2, 4) }]
    // Without the live engine, a poor move shows in green what was better.
    if (!engineOn && judged?.bestUci && judged.loss > 0.05) return [{ from: judged.bestUci.slice(0, 2), to: judged.bestUci.slice(2, 4), color: '#4c9a5b' }]
    return []
  }, [bestMove, engineOn, exercise, judged, settings.showBestMove, showBest])
  // The "better move" arrow starts from the position before the played move.
  const showsPrevious = !showBest && arrows.length > 0

  const { evaluation, principalVariation } = analysis
  const facts = useMemo<CoachFacts>(() => {
    const fen = game.node.fen
    return {
      fen,
      side: sideToMove(fen),
      score: evaluation,
      mainLine: principalVariation.length ? principalVariation : (judged?.replyLine ?? []),
      ...(judged && commentary
        ? {
            move: {
              san: judged.san,
              label: moveLabel(judged.fenBefore, judged.san),
              fenBefore: judged.fenBefore,
              fenAfter: judged.fenAfter,
              classification: judged.classification,
              expectedAfter: expectedFor(judged.score, judged.side),
              expectedBefore: Math.min(1, expectedFor(judged.score, judged.side) + judged.loss),
              bestSan: judged.bestSan,
              bestLine: judged.bestLine,
              replyLine: judged.replyLine,
              isSacrifice: judged.isSacrifice,
              missedMateIn: judged.missedMateIn,
              commentary,
            },
          }
        : {}),
    }
  }, [commentary, evaluation, game.node.fen, judged, principalVariation])

  const openingName = useMemo(() => book?.classify(game.fens) ?? null, [book, game.fens])
  // The report names the opening of the whole game, not of the position on the board.
  const gameOpening = useMemo(() => (book ? book.classify(line.map((node) => node.fen)) : undefined), [book, line])
  const captured = useMemo(() => capturedPieces(game.fens), [game.fens])
  const headers = game.tree.headers
  const white = stored?.white ?? headers.White ?? 'White'
  const black = stored?.black ?? headers.Black ?? 'Black'

  /** Returns null when the library has this game with other notes and the user must decide first. */
  const saveGame = async (then: 'save' | 'review', replace = false): Promise<StoredGame | null> => {
    const build = (known: StoredGame | undefined) =>
      toStoredGame(game.tree, {
        source: known?.source ?? 'pgn',
        id: known?.id ?? gameId ?? undefined,
        externalId: known?.externalId,
        url: known?.url,
        speed: known?.speed,
        rated: known?.rated,
        userSide: known?.userSide ?? null,
        opening: book?.classify(line.map((node) => node.fen)) ?? known?.opening ?? null,
      })
    let known = stored ?? undefined
    let next = build(known)
    if (!gameId) {
      // The same game may be in the library already, with the user's side and notes.
      known = (await store.load('games')).find((item) => item.id === next.id)
      if (known && known.pgn !== next.pgn && !replace) {
        setReplacing(then)
        return null
      }
      if (known) next = build(known)
    }
    if (known) next.playedAt = known.playedAt
    // A game entered on this board has no date tag and no players named, so it was played today.
    else if (!next.playedAt && ![headers.White, headers.Black].some((name) => name && name !== '?')) next.playedAt = Date.now()
    await store.put('games', next)
    setGameId(next.id)
    opened.current = `${next.id}|null|null`
    setParams({ game: next.id }, { replace: true })
    // A review of other moves would go on counting in the library and the reports.
    const outdated = (await store.load('reviews')).filter((item) => item.gameId === next.id && !fits(item, line))
    for (const item of outdated) await store.remove('reviews', item.id)
    if (then === 'save') notify(outdated.length ? 'Saved to your library. The moves changed, so the old review was removed.' : 'Saved to your library')
    return next
  }

  const startReview = async (replace = false) => {
    try {
      const saved = await saveGame('review', replace)
      if (!saved) return
      const result = await review.run(saved.id, line[0]!.fen, line.slice(1), settings.reviewDepth)
      if (!result) return
      await store.put('reviews', result)
      if (shown.current === saved.id) setTab('review')
      notify(shown.current === saved.id ? 'Review finished and saved' : `Review of ${saved.white} vs ${saved.black} finished and saved`)
    } catch (error) {
      notify(errorMessage(error, 'The review could not be finished.'), { tone: 'error' })
    }
  }

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text)
      notify(`${what} copied`)
    } catch {
      notify('Your browser did not allow copying.', { tone: 'error' })
    }
  }
  const reset = () => {
    openTree(createTree(), null)
    opened.current = 'null|null|null'
    setParams({}, { replace: true })
    setTab('moves')
  }
  const flip = () => setOrientation((side) => (side === 'w' ? 'b' : 'w'))

  const notSaved = (error: unknown) => notify(errorMessage(error, 'The game could not be saved.'), { tone: 'error' })
  const save = (replace = false) => void saveGame('save', replace).catch(notSaved)
  const downloadPgn = (review?: StoredReview) => {
    const pgn = toPgn(game.tree)
    downloadText(pgnFileName({ white, black }), review ? annotatedPgn({ pgn }, review) : pgn)
  }

  useShortcuts({
    ArrowLeft: game.back,
    ArrowRight: game.forward,
    ArrowUp: game.toStart,
    ArrowDown: game.toEnd,
    Home: game.toStart,
    End: game.toEnd,
    n: () => stepKey(1),
    p: () => stepKey(-1),
    b: () => {
      if (showBest) onPlay(bestMove!.uci)
      else if (!exercise && !engineOn && reviewed && canRetry(reviewed)) showBetter(ply)
    },
    t: startTrial,
    f: flip,
    e: () => setEngineOn(!engineOn),
    o: () => setOpening(true),
    '?': () => setHelp(true),
  })

  const welcome = useMemo(() => <AnalysisWelcome onOpen={() => setOpening(true)} onSetup={() => setEditing(true)} />, [])

  if (editing) {
    return (
      <>
        <PageHeader title="Set up a position" intro="Choose a piece, then click squares to place it." />
        <PositionEditor
          initial={game.node.fen}
          submitLabel="Analyze position"
          onCancel={() => setEditing(false)}
          onSubmit={(fen) => {
            reset()
            openTree(createTree(fen), null, sideToMove(fen))
            setEditing(false)
          }}
        />
      </>
    )
  }

  const turn = sideToMove(game.node.fen)
  const outcome = stored?.result
  const strip = (side: Side) => {
    const ratings = { w: stored?.whiteRating, b: stored?.blackRating }
    const clock = clockFor(game.path, side)
    const won = outcome === (side === 'w' ? '1-0' : '0-1')
    return (
      <PlayerStrip
        name={side === 'w' ? white : black}
        side={side}
        rating={ratings[side]}
        active={!ended && !status.over && turn === side}
        sub={stored?.userSide === side ? 'You' : undefined}
        captured={captured[side]}
        advantage={materialLead(game.node.fen, side)}
      >
        {outcome === '1/2-1/2' && <Badge>Draw</Badge>}
        {won && <Badge tone="pos">Winner</Badge>}
        {clock !== null && (
          <span className="rounded-md border border-line bg-well px-2.5 py-1 font-mono text-sm font-semibold">
            {Math.floor(clock / 60)}:{String(Math.floor(clock % 60)).padStart(2, '0')}
          </span>
        )}
      </PlayerStrip>
    )
  }
  const last = game.node.uci
  const badge = judged ? { square: judged.uci.slice(2, 4), kind: judged.classification, moveKey: `${game.current}:${judged.uci}`, burst: burst.run } : null

  return (
    <div className="analysis-page">
      <SlimHeader
        title="Analysis"
        icon={ScanSearch}
        hue="analysis"
        subtitle={stored ? `${white} vs ${black}, ${formatDate(stored.playedAt)}${stored.timeControl ? `, ${formatTimeControl(stored.timeControl)}` : ''}` : undefined}
        actions={
          <>
            {stored && (
              <Select
                label="Your side in this game"
                hideLabel
                value={stored.userSide ?? ''}
                onChange={(event) => void store.put('games', { ...stored, userSide: (event.target.value || null) as Side | null, updatedAt: Date.now() }).catch(notSaved)}
              >
                <option value="">Not my game</option>
                <option value="w">I played White</option>
                <option value="b">I played Black</option>
              </Select>
            )}
            <Button icon={FolderOpen} onClick={() => setOpening(true)}>
              <span className="max-sm:sr-only">Open</span>
            </Button>
            <Button icon={Grid3x3} onClick={() => setEditing(true)}>
              <span className="max-sm:sr-only">Set up</span>
            </Button>
            <Button icon={Save} disabled={line.length < 2} onClick={() => save()}>
              <span className="max-sm:sr-only">Save</span>
            </Button>
          </>
        }
      />
      {loadError && (
        <div className="mb-4">
          <Notice tone="error" action={<Button size="sm" onClick={reset}>Start empty</Button>}>
            {loadError}
          </Notice>
        </div>
      )}

      <div className="analysis-workspace">
        <div className="analysis-stage">
          <div className="analysis-board">
            {strip(orientation === 'w' ? 'b' : 'w')}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <EvalBar {...analysis.bar} orientation="w" vertical={false} className="sm:hidden" />
              <EvalBar {...analysis.bar} orientation={orientation} className="hidden sm:flex" />
              <div className="min-w-0 flex-1">
                <ChessBoard
                  fen={game.node.fen}
                  orientation={orientation}
                  movable={ended || exercise?.attempt ? null : 'both'}
                  onMove={onPlay}
                  lastMove={last ? { from: last.slice(0, 2), to: last.slice(2, 4) } : null}
                  arrows={arrows}
                  badge={badge}
                />
              </div>
            </div>
            {strip(orientation)}
          </div>
          <div className="analysis-dock">
            <BoardControls shortcuts game={game} onFlip={flip}>
              <IconButton label="Copy PGN" icon={Copy} onClick={() => void copy(toPgn(game.tree), 'PGN')} />
              <IconButton label="Clear board" icon={Trash2} onClick={reset} />
            </BoardControls>
          </div>
          <MoveInput onMove={onPlay} disabled={ended || Boolean(exercise?.attempt)} className="analysis-entry" />
        </div>

        <div className="analysis-console panel">
          <EnginePanel
            fen={game.node.fen}
            enabled={engineOn}
            onToggle={setEngineOn}
            analysis={analysis}
            orientation={orientation}
            onRetry={() => session.retry()}
            onPlay={playLine}
            onCopy={(moves) => void copy(numberedLine(game.node.fen, moves.map((move) => move.san)), 'Line')}
            blocked={ended && status.over ? ENDING_TEXT[status.reason] : reviewing ? 'Busy with the review' : null}
            concealed={concealed}
          />
          <div role="tablist" aria-label="Analysis views" className="analysis-tabs grid shrink-0 grid-cols-2 border-b border-line">
            {(['moves', 'review'] as const).map((value) => (
              <button
                key={value}
                role="tab"
                type="button"
                id={`tab-${value}`}
                aria-selected={tab === value}
                aria-controls="analysis-panel"
                tabIndex={tab === value ? 0 : -1}
                onKeyDown={(event) => {
                  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                  event.preventDefault()
                  const other = event.key === 'Home' ? 'moves' : event.key === 'End' ? 'review' : value === 'moves' ? 'review' : 'moves'
                  setTab(other)
                  document.getElementById(`tab-${other}`)?.focus()
                }}
                onClick={(event) => {
                  // After a mouse click the arrow keys should step through the game, not change the tab.
                  if (event.detail > 0) event.currentTarget.blur()
                  setTab(value)
                }}
                className={cx(
                  'flex h-9 items-center justify-center gap-2 text-[0.8125rem] transition-colors pointer-coarse:h-11',
                  tab === value ? 'font-semibold text-accent-text' : 'text-muted hover:bg-raised/60 hover:text-text',
                )}
              >
                {value === 'moves' ? <ListOrdered size={15} aria-hidden /> : <ScanSearch size={15} aria-hidden />}
                {value === 'moves' ? 'Moves' : 'Game review'}
              </button>
            ))}
          </div>
          {activeReview && activeReview.moves.length > 1 && (
            <div className="analysis-trace shrink-0 border-b border-line px-3 pt-1 pb-2.5">
              <GameTrace review={activeReview} ply={Math.max(0, branchPly)} onSelect={goPly} times={timesByMove} />
            </div>
          )}
          <div id="analysis-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="analysis-panel flex min-h-0 flex-1 flex-col">
            {tab === 'moves' ? (
              <>
                {openingName && (
                  <p className="shrink-0 truncate border-b border-line px-3 py-1.5 text-[0.8125rem]" title={openingName.name}>
                    <span className="mr-2 font-mono text-muted">{openingName.eco}</span>
                    {openingName.name}
                  </p>
                )}
                <MoveSheet tree={game.tree} current={game.current} onSelect={go} classes={classes} scores={scores} times={times} emptyText={welcome} onPromote={game.promote} onRemove={remove} />
                {status.over && <p className="border-t border-line px-3 py-2 text-sm font-semibold">{ended ? ENDING_TEXT[status.reason] : `${ENDING_TEXT[status.reason]} can be claimed here`}</p>}
                <div className="flex shrink-0 flex-wrap items-center gap-x-4 border-t border-line px-3 py-1.5">
                  <button type="button" onClick={() => void copy(game.node.fen, 'FEN')} className={TEXT_ACTION}>
                    Copy FEN
                  </button>
                  <button type="button" onClick={() => downloadPgn()} className={TEXT_ACTION}>
                    Download PGN
                  </button>
                  {activeReview && !exercise && (
                    <button type="button" onClick={() => downloadPgn(activeReview)} className={TEXT_ACTION}>
                      Download annotated
                    </button>
                  )}
                  <button type="button" onClick={() => setHelp(true)} className={cx(TEXT_ACTION, 'ml-auto max-sm:hidden')}>
                    Keyboard shortcuts
                  </button>
                </div>
              </>
            ) : concealed ? (
              <p className="p-4 text-sm text-muted">The review is hidden while you look for a move, because it names the better one.</p>
            ) : (
              <ReviewPanel
                review={activeReview}
                white={white}
                black={black}
                plies={line.length - 1}
                progress={progress}
                onStart={() => void startReview()}
                onCancel={review.cancel}
                onSelect={goPly}
                currentPly={ply}
                filter={filter}
                onFilter={setFilter}
                opening={gameOpening}
                userSide={stored?.userSide ?? null}
              />
            )}
          </div>
          <div className="analysis-insight" data-compact={tab === 'review' && !exercise ? '' : undefined} data-trial={exercise ? '' : undefined}>
            {activeReview && !reviewing && !exercise && (
              <ReviewNav
                moments={moments}
                filter={filter}
                ply={branchPly}
                inVariation={!onMainline}
                move={reviewed}
                onGo={goPly}
                onBest={() => showBetter(ply)}
                onTry={startTrial}
                // The variation that shows a better move leads back to the move it improves on.
                onReturn={() => goPly(Math.min(branchPly + 1, line.length - 1))}
              />
            )}
            {showsPrevious && <p className="sr-only">The arrow shows the better move from the previous position.</p>}
            {exercise ? (
              <div className="scroll-thin min-h-0 flex-1 overflow-y-auto border-t border-line">
                <TrialCard
                  trial={exercise}
                  verdict={verdict}
                  engineOn={engineOn}
                  onAgain={() => {
                    dropAttempt()
                    go(exercise.before)
                  }}
                  onAnswer={() => {
                    dropAttempt()
                    setTrial(null)
                    showBetter(exercise.move.ply)
                  }}
                  onLeave={() => {
                    dropAttempt()
                    goPly(exercise.move.ply)
                  }}
                  onEngine={() => setEngineOn(true)}
                />
              </div>
            ) : (
              <MoveCommentary
                key={analysis.positionId}
                facts={facts}
                move={reviewing ? null : judged}
                commentary={reviewing ? null : commentary}
                status={analysisStatus}
                analyzing={reviewing || (engineOn && !ended && analysisStatus !== 'error')}
                hasLive={evaluation !== null && !reviewing}
                reviewedGame={Boolean(activeReview)}
                onReplay={brilliant && celebrate ? burst.replay : undefined}
              />
            )}
          </div>
        </div>
      </div>
      <ConfirmModal
        open={replacing !== null}
        title="Replace the version in your library?"
        confirmLabel="Replace"
        onClose={() => setReplacing(null)}
        onConfirm={() => {
          const then = replacing
          setReplacing(null)
          if (then === 'review') void startReview(true)
          else save(true)
        }}
      >
        Your library has this game with different comments or variations. Replacing overwrites them. To keep them, cancel and open the game from your library.
      </ConfirmModal>
      <ShortcutsDialog open={help} onClose={() => setHelp(false)} />
      <OpenDialog
        open={opening}
        onClose={() => setOpening(false)}
        onLoad={(tree) => {
          reset()
          openTree(tree, null)
        }}
      />
    </div>
  )
}

function clockFor(path: ReturnType<typeof useGameTree>['path'], side: Side): number | null {
  for (let i = path.length - 1; i > 0; i -= 1) {
    if (path[i]!.clock !== undefined && sideToMove(path[i - 1]!.fen) === side) return path[i]!.clock!
  }
  return null
}

