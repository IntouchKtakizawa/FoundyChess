import { Fragment, memo, useEffect, useRef, type ReactNode } from 'react'
import { DISPLAY_INFO, type DisplayKind } from '@/features/analysis/display'
import { getNode, mainline, moveLabel, type GameTree } from '@/features/chess/tree'
import { cx } from '@/utils'
import { ClassIcon } from './ClassIcon'

const NAG_TEXT: Record<number, string> = { 1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!' }
/** Ordinary moves get a quieter icon so that the eye finds the turning points. */
const QUIET: DisplayKind[] = ['best', 'excellent', 'good', 'book']

interface Props {
  tree: GameTree
  current: number
  onSelect: (id: number) => void
  classes?: ReadonlyMap<number, DisplayKind>
  emptyText?: ReactNode
}

/** The move list, laid out like a paper scoresheet with variations underneath. */
export const MoveSheet = memo(function MoveSheet({ tree, current, onSelect, classes, emptyText }: Props) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const active = box.current?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!active || !box.current) return
    // scrollIntoView would also scroll the page, which moves the board away on phones.
    const top = active.offsetTop - box.current.offsetTop
    if (top < box.current.scrollTop + 36 || top > box.current.scrollTop + box.current.clientHeight - 60) {
      box.current.scrollTop = top - box.current.clientHeight / 2
    }
  }, [current, tree])

  const line = mainline(tree).slice(1)
  if (!line.length) {
    return (
      <div data-testid="move-sheet-empty" className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {typeof emptyText === 'string' || !emptyText ? <p className="p-4 text-sm text-muted">{emptyText ?? 'No moves yet. Play on the board to begin.'}</p> : emptyText}
      </div>
    )
  }

  const cell = (id: number) => {
    const node = getNode(tree, id)
    const kind = classes?.get(id)
    return (
      <button
        key={id}
        type="button"
        aria-current={id === current}
        aria-label={`${node.san}${kind ? `, ${DISPLAY_INFO[kind].label}` : ''}`}
        title={kind ? `${DISPLAY_INFO[kind].label}: ${DISPLAY_INFO[kind].meaning}` : undefined}
        onClick={() => onSelect(id)}
        className={cx(
          'flex min-h-9 w-full items-center justify-between rounded-lg px-2.5 text-left font-mono text-[0.9375rem] transition-colors',
          id === current ? 'bg-accent font-bold text-on-accent' : 'hover:bg-raised',
        )}
      >
        <span>{node.san}</span>
        {kind ? (
          <ClassIcon kind={kind} size={QUIET.includes(kind) ? 16 : 18} className={QUIET.includes(kind) && id !== current ? 'opacity-90' : undefined} />
        ) : (
          <span className="font-sans text-[0.8125rem] font-bold">{(node.nags ?? []).map((nag) => NAG_TEXT[nag]).join('')}</span>
        )}
      </button>
    )
  }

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
      <div key={`x${node.id}`} className="my-1 ml-9 border-l-2 border-line pl-2.5 text-[0.8125rem] text-muted">
        {node.comment && <p>{node.comment}</p>}
        {siblings.map((id) => (
          <div key={id} className="flex flex-wrap items-baseline">
            <Variation tree={tree} id={id} current={current} onSelect={onSelect} classes={classes} />
          </div>
        ))}
      </div>
    )
    if (side === 'w') {
      flush()
      pending = { number, white: cell(node.id) }
      if (extra) {
        flush()
        rows.push(extra)
      }
    } else {
      rows.push(<Row key={`b${number}`} number={number} white={pending?.white ?? <span className="px-2 text-faint">…</span>} black={cell(node.id)} />)
      pending = null
      if (extra) rows.push(extra)
    }
  }
  flush()
  return (
    <div ref={box} data-testid="move-sheet" className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-2 [overflow-wrap:anywhere]">
      <div className="sticky top-0 z-10 grid grid-cols-[2.4rem_1fr_1fr] gap-1 border-b border-line bg-surface py-2 text-xs font-medium text-muted">
        <span className="pr-1.5 text-right">#</span>
        <span className="px-2.5">White</span>
        <span className="px-2.5">Black</span>
      </div>
      {rows}
    </div>
  )
})

function Row({ number, white, black }: { number: number; white: ReactNode; black: ReactNode }) {
  return (
    <div className="grid grid-cols-[2.4rem_1fr_1fr] items-center gap-1 rounded-lg py-px odd:bg-raised/35">
      <span className="pr-1.5 text-right font-mono text-[0.75rem] text-faint">{number}</span>
      {white}
      {black ?? <span />}
    </div>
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
        className={cx('rounded px-1 py-0.5 font-mono', nodeId === current ? 'bg-accent font-bold text-on-accent' : 'hover:bg-raised hover:text-text')}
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
