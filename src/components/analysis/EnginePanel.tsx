import { Cpu, EyeOff, Minus, Plus, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Button, IconButton, Notice, Segmented } from '@/components/ui'
import { useSettings } from '@/contexts/SettingsContext'
import type { AnalysisState } from '@/features/analysis/session'
import { useEnginePhase } from '@/hooks/useEngine'
import type { Side } from '@/types'
import { EngineLines } from './EngineLines'
import type { LineStep } from './lines'

interface Props {
  fen: string
  enabled: boolean
  onToggle: (value: boolean) => void
  analysis: Pick<AnalysisState, 'fen' | 'status' | 'lines' | 'depth' | 'nps' | 'error'>
  onRetry: () => void
  orientation?: Side
  /** Plays moves from this position into the game. */
  onPlay: (moves: string[]) => void
  onCopy?: (moves: readonly LineStep[]) => void
  /** Set when the position is over or a review is using the engine. */
  blocked?: string | null
  /** The user is looking for the answer that the lines would give away. */
  concealed?: boolean
}

const MAX_LINES = 5

export function EnginePanel({ fen, enabled, onToggle, analysis, onRetry, orientation = 'w', onPlay, onCopy, blocked, concealed = false }: Props) {
  const { settings, update } = useSettings()
  const [open, setOpen] = useState(false)
  const phase = useEnginePhase()
  const target = settings.engineDepth
  const { error } = analysis
  const running = analysis.status === 'searching' || analysis.status === 'refining'
  return (
    <section aria-label="Engine" className="engine-tools shrink-0 border-b border-line">
      <div className="flex min-h-11 items-center gap-2 pr-1.5 pl-2.5">
        <span className="relative">
          <Cpu aria-hidden size={18} className="text-muted" />
          {enabled && running && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2 rounded-full border border-surface bg-pos [animation:pulse-soft_1.1s_ease-in-out_infinite]" />}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[0.8125rem] font-semibold">Stockfish 19 lite</p>
          <p className="truncate text-[0.75rem] text-muted" aria-live="off">
            {!enabled
              ? 'Off'
              : blocked
                ? blocked
                : phase === 'loading'
                  ? 'Loading engine (1.8 MB)…'
                  : analysis.depth
                    ? `Depth ${analysis.depth}${running && analysis.depth < target ? `/${target}` : ''}${analysis.status === 'complete' ? ', done' : ''}${analysis.nps ? `, ${Math.round(analysis.nps / 1000).toLocaleString('en')}k nodes/s` : ''}`
                    : 'Starting…'}
          </p>
        </div>
        {enabled && (
          <div role="group" aria-label="Engine lines shown" className="flex shrink-0 items-center rounded-md border border-line">
            <Step label="Fewer lines" icon={Minus} disabled={settings.engineLines <= 1} onClick={() => update({ engineLines: settings.engineLines - 1 })} />
            <span className="w-4 text-center font-mono text-[0.8125rem] font-semibold" title="Engine lines">
              {settings.engineLines}
            </span>
            <Step label="More lines" icon={Plus} disabled={settings.engineLines >= MAX_LINES} onClick={() => update({ engineLines: settings.engineLines + 1 })} />
          </div>
        )}
        <IconButton label="Engine settings" icon={SlidersHorizontal} active={open} onClick={() => setOpen((value) => !value)} aria-expanded={open} className="size-8" />
        <Button size="sm" aria-keyshortcuts="e" variant={enabled ? 'secondary' : 'primary'} aria-pressed={enabled} onClick={() => onToggle(!enabled)}>
          {enabled ? 'Stop' : 'Analyze'}
        </Button>
      </div>

      {enabled && !blocked && !error && running && (
        <div role="progressbar" aria-label="Search depth" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(target, analysis.depth)} className="h-0.5 bg-line">
          <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${Math.min(100, (analysis.depth / target) * 100)}%` }} />
        </div>
      )}

      {open && (
        <div className="engine-preferences grid gap-3 border-t border-line bg-raised/50 p-3 text-sm">
          <label className="grid grid-cols-[6rem_1fr_2.5rem] items-center gap-3">
            <span className="text-muted">Depth</span>
            <input type="range" aria-label="Depth" min={6} max={30} value={settings.engineDepth} onChange={(event) => update({ engineDepth: Number(event.target.value) })} className="accent-accent" />
            <span className="text-right font-mono">{settings.engineDepth}</span>
          </label>
          <div className="grid grid-cols-[6rem_1fr] items-center gap-3">
            <span className="text-muted">Time limit</span>
            <Segmented
              label="Time limit per position"
              value={settings.engineSeconds}
              onChange={(engineSeconds) => update({ engineSeconds })}
              options={[
                { value: 0, label: 'None' },
                { value: 3, label: '3 s' },
                { value: 10, label: '10 s' },
                { value: 30, label: '30 s' },
              ]}
            />
          </div>
        </div>
      )}

      {enabled && error && (
        <div className="p-3 pt-0">
          <Notice tone="error" action={<Button size="sm" onClick={onRetry}>Retry</Button>}>
            {error}
          </Notice>
        </div>
      )}
      {enabled &&
        !blocked &&
        !error &&
        (concealed ? (
          <p className="flex items-center gap-2 border-t border-line px-3 py-2 text-[0.8125rem] text-muted">
            <EyeOff size={14} aria-hidden /> Lines are hidden while you look for a move.
          </p>
        ) : (
          // The analysis follows the board one step later, and old lines do not fit the new position.
          <EngineLines fen={fen} lines={analysis.fen === fen ? analysis.lines : []} count={settings.engineLines} running={running} orientation={orientation} onPlay={onPlay} onCopy={onCopy} />
        ))}
    </section>
  )
}

function Step({ label, icon: Icon, disabled, onClick }: { label: string; icon: typeof Plus; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="inline-flex size-6 items-center justify-center rounded text-muted hover:bg-raised hover:text-text disabled:opacity-35 pointer-coarse:size-11">
      <Icon size={13} aria-hidden />
    </button>
  )
}
