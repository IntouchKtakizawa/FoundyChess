import { ChevronsUp, Trash2 } from 'lucide-react'
import { Fragment, memo, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { DISPLAY_INFO, type DisplayKind } from '@/features/analysis/display'
import { getNode, mainline, moveLabel, pathTo, type GameTree, type MoveNode } from '@/features/chess/tree'
import { formatScore } from '@/features/engine/score'
import type { Score } from '@/types'
import { cx } from '@/utils'
import { ClassIcon } from './ClassIcon'
import { formatSpent } from './lines'

const NAG_TEXT: Record<number, string> = { 1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!' }
/** Ordinary moves get a quieter icon so that the eye finds the turning points. */
const QUIET: DisplayKind[] = ['best', 'excellent', 'good', 'book']

interface Props {
  tree: GameTree
  current: number
  onSelect: (id: number) => void
  classes?: ReadonlyMap<number, DisplayKind>
  /** Evaluation after each move, by node. */
  scores?: ReadonlyMap<number, Score>
  /** Seconds spent on each move, by node. */
  times?: ReadonlyMap<number, number>
  emptyText?: ReactNode
  /** With both, the variation on the board gets buttons to promote and delete it. */
  onPromote?: (id: number) => void
  onRemove?: (id: number) => void
}

/** The move list, laid out like a paper scoresheet with variations underneath. */
export const MoveSheet = memo(function MoveSheet({ tree, current, onSelect, classes, scores, times, emptyText, onPromote, onRemove }: Props) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const active = box.current?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!box.current) return
    // The start of the game has no entry of its own.
    if (!active) {
      box.current.scrollTop = 0
      return
    }
    // scrollIntoView would also scroll the page, which moves the board away on phones.
    const top = active.getBoundingClientRect().top - box.current.getBoundingClientRect().top + box.current.scrollTop
    if (top < box.current.scrollTop + 36 || top > box.current.scrollTop + box.current.clientHeight - 60) {
      box.current.scrollTop = top - box.current.clientHeight / 2
    }
  }, [current, tree])
  const path = useMemo(() => new Set(pathTo(tree, current).map((node) => node.id)), [current, tree])

  const line = mainline(tree).slice(1)
  if (!line.length) {
    return (
      <div data-testid="move-sheet-empty" className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {typeof emptyText === 'string' || !emptyText ? <p className="p-4 text-sm text-muted">{emptyText ?? 'No moves yet. Play on the board to begin.'}</p> : emptyText}
      </div>
    )
  }

  const cell = (node: MoveNode) => <Cell node={node} active={node.id === current} onSelect={onSelect} kind={classes?.get(node.id)} score={scores?.get(node.id)} spent={times?.get(node.id)} />
  const rows: ReactNode[] = []
  let pending: { number: number; white: ReactNode } | null = null
  const flush = () => {
    if (!pending) return
    rows.push(<Row key={`w${pending.number}`} number={pending.number} white={pending.white} black={null} />)
    pending = null
  }
  for (const node of line) {
    const { number, side } = moveLabel(tree, node)
    const siblings = getNode(tree, node.parent!).children.slice(1)
    const extra = (node.comment || siblings.length > 0) && (
      <div key={`x${node.id}`} className="my-1 ml-8 border-l-2 border-line pl-2 text-[0.8125rem] text-muted">
        {node.comment && <p>{node.comment}</p>}
        {siblings.map((id) => (
          <div key={id} className="flex flex-wrap items-center">
            <Variation tree={tree} id={id} current={current} onSelect={onSelect} classes={classes} />
            {path.has(id) && onPromote && onRemove && (
              <span className="ml-1 inline-flex">
                <VariationButton label="Make main line" icon={ChevronsUp} onClick={() => onPromote(current)} />
                <VariationButton label="Delete from here" icon={Trash2} onClick={() => onRemove(current)} />
              </span>
            )}
          </div>
        ))}
      </div>
    )
    if (side === 'w') {
      flush()
      pending = { number, white: cell(node) }
      if (extra) {
        flush()
        rows.push(extra)
      }
    } else {
      rows.push(<Row key={`b${number}`} number={number} white={pending?.white ?? <span className="px-2 text-faint">…</span>} black={cell(node)} />)
      pending = null
      if (extra) rows.push(extra)
    }
  }
  flush()
  return (
    <div ref={box} data-testid="move-sheet" className="move-sheet scroll-thin min-h-0 flex-1 overflow-y-auto px-1.5 pb-2 [overflow-wrap:anywhere]">
      <div className="sticky top-0 z-10 grid grid-cols-[2rem_1fr_1fr] gap-1 border-b border-line bg-surface py-1 text-xs font-medium text-muted">
        <span className="pr-1.5 text-right">#</span>
        <span className="px-2">White</span>
        <span className="px-2">Black</span>
      </div>
      {rows}
    </div>
  )
})

/** Memoised, so that holding down an arrow key only draws the two moves that change. */
const Cell = memo(function Cell({ node, active, kind, score, spent, onSelect }: { node: MoveNode; active: boolean; kind?: DisplayKind; score?: Score; spent?: number; onSelect: (id: number) => void }) {
  const hint = [kind && `${DISPLAY_INFO[kind].label}: ${DISPLAY_INFO[kind].meaning}`, score && `Evaluation ${formatScore(score)}.`, spent !== undefined && `${formatSpent(spent)} spent.`].filter(Boolean).join(' ')
  const quiet = kind !== undefined && QUIET.includes(kind)
  return (
    // The button covers the whole cell, but only the move names it. Time and evaluation are read as text of their own.
    <div
      className={cx(
        'relative flex min-h-[1.8rem] min-w-0 items-center gap-1.5 rounded-md px-2 font-mono text-[0.875rem] transition-colors pointer-coarse:min-h-11',
        active ? 'bg-accent font-bold text-on-accent' : 'hover:bg-raised',
      )}
    >
      <button
        type="button"
        aria-current={active}
        aria-label={`${node.san}${kind ? `, ${DISPLAY_INFO[kind].label}` : ''}`}
        title={hint || undefined}
        onClick={() => onSelect(node.id)}
        className="flex-1 text-left outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-current"
      >
        {node.san}
      </button>
      {spent !== undefined && <span className={cx('move-time text-[0.6875rem] font-normal', !active && 'text-faint')}>{formatSpent(spent)}</span>}
      {score && <span className={cx('move-score w-9 text-right text-[0.6875rem] font-normal', !active && 'text-muted')}>{formatScore(score)}</span>}
      {kind ? (
        <ClassIcon kind={kind} size={quiet ? 14 : 16} className={quiet && !active ? 'mx-px opacity-90' : quiet ? 'mx-px' : undefined} />
      ) : (
        <span className="font-sans text-[0.8125rem] font-bold">{(node.nags ?? []).map((nag) => NAG_TEXT[nag]).join('')}</span>
      )}
    </div>
  )
})

function Row({ number, white, black }: { number: number; white: ReactNode; black: ReactNode }) {
  return (
    <div className="grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1 rounded-lg odd:bg-raised/35">
      <span className="pr-1.5 text-right font-mono text-[0.75rem] text-faint">{number}</span>
      {white}
      {black ?? <span />}
    </div>
  )
}

function VariationButton({ label, icon: Icon, onClick }: { label: string; icon: typeof Trash2; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="inline-flex size-6 items-center justify-center rounded text-muted hover:bg-raised hover:text-text pointer-coarse:size-11">
      <Icon size={14} aria-hidden />
    </button>
  )
}

function Variation({ tree, id, current, onSelect, classes }: Pick<Props, 'tree' | 'current' | 'onSelect' | 'classes'> & { id: number }) {
  const parts: ReactNode[] = []
  let at: number | undefined = id
  let first = true
  while (at !== undefined) {
    const node = getNode(tree, at)
    const { number, side } = moveLabel(tree, node)
    const nodeId = at
    const kind = classes?.get(nodeId)
    parts.push(
      <button
        key={nodeId}
        type="button"
        aria-current={nodeId === current}
        title={kind ? `${DISPLAY_INFO[kind].label}: ${DISPLAY_INFO[kind].meaning}` : undefined}
        onClick={() => onSelect(nodeId)}
        className={cx('rounded px-1 py-0.5 font-mono pointer-coarse:min-h-11 pointer-coarse:min-w-9', nodeId === current ? 'bg-accent font-bold text-on-accent' : 'hover:bg-raised hover:text-text')}
      >
        {side === 'w' ? `${number}.` : first ? `${number}…` : ''}
        {node.san}
        {kind && !QUIET.includes(kind) && <ClassIcon kind={kind} size={14} label className="ml-0.5 inline-block align-[-2px]" />}
      </button>,
    )
    if (node.comment) parts.push(<span key={`c${nodeId}`} className="px-1 italic">{node.comment}</span>)
    if (!first) {
      for (const sibling of getNode(tree, node.parent!).children.slice(1)) {
        parts.push(
          <Fragment key={`v${sibling}`}>
            (<Variation tree={tree} id={sibling} current={current} onSelect={onSelect} classes={classes} />)
          </Fragment>,
        )
      }
    }
    at = node.children[0]
    first = false
  }
  return <>{parts}</>
}
