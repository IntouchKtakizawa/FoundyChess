import { Bot, Cpu, Grid3x3, Swords, Users } from 'lucide-react'
import { useState } from 'react'
import { ChessBoard } from '@/components/board/ChessBoard'
import { PieceChip } from '@/components/board/PieceChip'
import { PositionEditor } from '@/components/board/PositionEditor'
import { Button, IconTile, Notice, PageHeader } from '@/components/ui'
import { checkFen, START_FEN } from '@/features/chess/position'
import { COMPUTER_LEVELS } from '@/features/engine/strength'
import { TIME_CONTROLS, type PlayConfig } from '@/features/play/game'
import type { Side } from '@/types'
import { cx } from '@/utils'
import { OptionCard } from './OptionCard'

const LEVEL_PIECE = ['P', 'N', 'B', 'R', 'Q', 'K'] as const

const minutes = (ms: number) => `${ms / 60_000} min`

function Group({ legend, children, hint }: { legend: string; children: React.ReactNode; hint?: string }) {
  return (
    <fieldset className="min-w-0">
      <legend className="eyebrow mb-2.5">{legend}</legend>
      {children}
      {hint && <p className="mt-2.5 text-[0.8125rem] text-faint">{hint}</p>}
    </fieldset>
  )
}

export function Setup({ initialFen, onStart }: { initialFen: string | null; onStart: (config: PlayConfig) => void }) {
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
  const computer = mode === 'computer'
  return (
    <>
      <PageHeader
        title="Play"
        icon={Swords}
        hue="play"
        eyebrow="New game"
        intro="Play Stockfish or share the board with someone next to you. Finished games go to your library. They are never rated."
      />
      <form
        className="grid items-start gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]"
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
        <div className="stagger grid gap-6">
          <Group legend="Opponent">
            <div className="grid gap-3 sm:grid-cols-2">
              <OptionCard name="mode" checked={computer} onChange={() => setMode('computer')} className="items-center">
                <IconTile icon={Bot} hue="play" size="lg" solid />
                <span className="min-w-0">
                  <span className="block font-semibold">Against the computer</span>
                  <span className="block text-[0.8125rem] text-muted">Stockfish, in seven levels</span>
                </span>
              </OptionCard>
              <OptionCard name="mode" checked={!computer} onChange={() => setMode('local')} className="items-center">
                <IconTile icon={Users} hue="analysis" size="lg" solid />
                <span className="min-w-0">
                  <span className="block font-semibold">Two players</span>
                  <span className="block text-[0.8125rem] text-muted">One board, taking turns</span>
                </span>
              </OptionCard>
            </div>
          </Group>

          {computer && (
            <>
              <Group legend="Strength" hint="Levels are ordered by strength. They have not been measured against rated players, so no rating is given.">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {COMPUTER_LEVELS.map((item) => (
                    <OptionCard key={item.id} name="level" checked={item.id === level} onChange={() => setLevel(item.id)} className={cx('items-start', item.id === COMPUTER_LEVELS.length && 'sm:col-span-2')}>
                      {item.id <= LEVEL_PIECE.length ? <PieceChip piece={LEVEL_PIECE[item.id - 1]} /> : <IconTile icon={Cpu} hue="play" size="md" solid className="size-10" />}
                      <span className="min-w-0 flex-1 pr-5">
                        <span className="block font-semibold">{item.name}</span>
                        <span className={cx('mt-0.5 block text-[0.8125rem] leading-snug text-muted', item.id !== level && 'max-sm:hidden')}>{item.description}</span>
                        <span aria-hidden className="mt-2 flex gap-1">
                          {COMPUTER_LEVELS.map((pip) => (
                            <span key={pip.id} className={cx('h-1.5 w-5 rounded-full', pip.id <= item.id ? 'bg-accent' : 'bg-line-strong/60')} />
                          ))}
                        </span>
                      </span>
                    </OptionCard>
                  ))}
                </div>
              </Group>

              <Group legend="Your side">
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      ['w', 'White'],
                      ['b', 'Black'],
                      ['random', 'Random'],
                    ] as const
                  ).map(([value, label]) => (
                    <OptionCard key={value} name="side" checked={color === value} onChange={() => setColor(value)} className="flex-col items-center gap-2 py-3.5">
                      {value === 'random' ? (
                        <span aria-hidden className="relative block size-14">
                          <PieceChip side="w" size="lg" className="absolute inset-0 [clip-path:inset(0_50%_0_0)]" />
                          <PieceChip side="b" size="lg" className="absolute inset-0 [clip-path:inset(0_0_0_50%)]" />
                        </span>
                      ) : (
                        <PieceChip piece="K" side={value} size="lg" />
                      )}
                      <span className="text-sm font-semibold">{label}</span>
                    </OptionCard>
                  ))}
                </div>
              </Group>
            </>
          )}

          <Group legend="Clock">
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
              {TIME_CONTROLS.map((item, value) => (
                <OptionCard key={item.label} name="clock" checked={clock === value} onChange={() => setClock(value)} className="flex-col items-center gap-0.5 px-2 py-3 text-center">
                  <span className="stat-num text-lg">{item.baseMs ? item.label : 'None'}</span>
                  <span className="text-[0.75rem] text-muted">{item.baseMs ? `${minutes(item.baseMs)}${item.incrementMs ? `, +${item.incrementMs / 1000} s` : ''}` : 'No clock'}</span>
                </OptionCard>
              ))}
            </div>
          </Group>
        </div>

        <aside className="contents lg:grid lg:gap-4 lg:sticky lg:top-6">
          {valid && !valid.ok && <Notice tone="error">{valid.error}</Notice>}
          <div className="max-lg:mx-auto max-lg:w-full max-lg:max-w-sm">
            <ChessBoard fen={startFen} orientation={computer && color === 'b' ? 'b' : 'w'} label="Starting position" />
          </div>
          <div className="flex items-center justify-between gap-2">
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
          <div className="max-lg:sticky max-lg:bottom-[4.75rem] max-lg:z-10 max-lg:-mx-1 max-lg:rounded-2xl max-lg:bg-bg/90 max-lg:p-1 max-lg:backdrop-blur">
            <Button type="submit" variant="primary" size="lg" className="w-full" icon={computer ? Bot : Users}>
              Start game
            </Button>
          </div>
        </aside>
      </form>
    </>
  )
}
