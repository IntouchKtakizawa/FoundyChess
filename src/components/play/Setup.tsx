import { Bot, Grid3x3, Users } from 'lucide-react'
import { useState } from 'react'
import { MiniBoard } from '@/components/board/MiniBoard'
import { PieceChip } from '@/components/board/PieceChip'
import { PositionEditor } from '@/components/board/PositionEditor'
import { TOUCH } from '@/components/layout/touch'
import { Button, IconTile, Notice, PageHeader } from '@/components/ui'
import { checkFen, START_FEN } from '@/features/chess/position'
import { COMPUTER_LEVELS } from '@/features/engine/strength'
import { TIME_CONTROLS, type PlayConfig } from '@/features/play/game'
import type { Side } from '@/types'
import { cx } from '@/utils'
import { OptionCard, OptionRow } from './OptionCard'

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
        <div className="grid min-w-0 gap-6">
          <Group legend="Opponent">
            <div className="grid gap-3 sm:grid-cols-2">
              <OptionCard name="mode" checked={computer} onChange={() => setMode('computer')} className="items-center">
                <IconTile icon={Bot} hue="neutral" />
                <span className="min-w-0">
                  <span className="block font-semibold">Against the computer</span>
                  <span className="block text-[0.8125rem] text-muted">Stockfish, in seven levels</span>
                </span>
              </OptionCard>
              <OptionCard name="mode" checked={!computer} onChange={() => setMode('local')} className="items-center">
                <IconTile icon={Users} hue="neutral" />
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
                <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                  {COMPUTER_LEVELS.map((item) => (
                    <OptionRow key={item.id} name="level" checked={item.id === level} onChange={() => setLevel(item.id)}>
                      <span className="w-24 shrink-0 text-sm font-semibold">{item.name}</span>
                      <span className={cx('min-w-0 flex-1 text-[0.8125rem] leading-snug text-muted', item.id !== level && 'max-sm:sr-only')}>{item.description}</span>
                      <span aria-hidden className="ml-auto flex shrink-0 gap-0.5">
                        {COMPUTER_LEVELS.map((pip) => (
                          <span key={pip.id} className={cx('h-3 w-1 rounded-full', pip.id <= item.id ? 'bg-accent' : 'bg-line-strong/60')} />
                        ))}
                      </span>
                    </OptionRow>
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
                    <OptionCard key={value} name="side" checked={color === value} onChange={() => setColor(value)} className="items-center gap-2.5 px-3 py-2 max-sm:flex-col max-sm:gap-1">
                      {value === 'random' ? (
                        <span aria-hidden className="relative block size-10 shrink-0">
                          <PieceChip side="w" className="absolute inset-0 [clip-path:inset(0_50%_0_0)]" />
                          <PieceChip side="b" className="absolute inset-0 [clip-path:inset(0_0_0_50%)]" />
                        </span>
                      ) : (
                        <PieceChip piece="K" side={value} />
                      )}
                      <span className="text-sm font-semibold">{label}</span>
                    </OptionCard>
                  ))}
                </div>
              </Group>
            </>
          )}

          <Group legend="Clock">
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
              {TIME_CONTROLS.map((item, value) => (
                <OptionCard key={item.label} name="clock" checked={clock === value} onChange={() => setClock(value)} className="flex-col items-center gap-0.5 px-2 py-3 text-center">
                  <span className="stat-num text-base">{item.baseMs ? item.label : 'None'}</span>
                  <span className="text-[0.75rem] text-muted">{item.baseMs ? `${minutes(item.baseMs)}${item.incrementMs ? `, +${item.incrementMs / 1000} s` : ''}` : 'No clock'}</span>
                </OptionCard>
              ))}
            </div>
          </Group>
        </div>

        <aside className="contents lg:grid lg:gap-4 lg:sticky lg:top-6">
          {valid && !valid.ok && <Notice tone="error">{valid.error}</Notice>}
          <div className="max-lg:mx-auto max-lg:w-full max-lg:max-w-sm">
            <MiniBoard fen={startFen} orientation={computer && color === 'b' ? 'b' : 'w'} className="w-full" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted">{startFen === START_FEN ? 'Standard starting position' : 'Custom position'}</span>
            <div className={cx('flex gap-2', TOUCH)}>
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
          <div className="max-lg:sticky max-lg:bottom-[calc(4.25rem+env(safe-area-inset-bottom))] max-lg:z-10 max-lg:-mx-1 max-lg:rounded-xl max-lg:bg-bg max-lg:p-1">
            <Button type="submit" variant="primary" size="lg" className="w-full" icon={computer ? Bot : Users}>
              Start game
            </Button>
          </div>
        </aside>
      </form>
    </>
  )
}
