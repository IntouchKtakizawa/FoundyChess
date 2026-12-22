import { Cpu, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Button, IconButton, Notice, Segmented, Skeleton } from '@/components/ui'
import { useSettings } from '@/contexts/SettingsContext'
import { lineToSan, numberedLine, playMove } from '@/features/chess/position'
import { formatScore } from '@/features/engine/score'
import type { AnalysisState } from '@/features/analysis/session'
import { useEnginePhase } from '@/hooks/useEngine'
import { cx } from '@/utils'

interface Props {
  fen: string
  enabled: boolean
  onToggle: (value: boolean) => void
  analysis: Pick<AnalysisState, 'status' | 'lines' | 'depth' | 'nps' | 'error'>
  onRetry: () => void
  onPlay: (uci: string) => void
  /** Set when the position is over or a review is using the engine. */
  blocked?: string | null
}

export function EnginePanel({ fen, enabled, onToggle, analysis, onRetry, onPlay, blocked }: Props) {
  const { settings, update } = useSettings()
  const [open, setOpen] = useState(false)
  const phase = useEnginePhase()
  const target = settings.engineDepth
  const { error } = analysis
  const running = analysis.status === 'searching' || analysis.status === 'refining'
  return (
    <section aria-label="Engine" className="engine-tools shrink-0 border-b border-line">
      <div className="flex min-h-14 items-center gap-3 pr-2 pl-3">
        <span className="relative">
          <Cpu aria-hidden size={22} className="text-muted" />
          {enabled && running && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-surface bg-pos [animation:pulse-soft_1.1s_ease-in-out_infinite]" />}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[0.9375rem] font-semibold">Stockfish 19 lite</p>
          <p className="truncate text-[0.75rem] text-muted" aria-live="off">
            {!enabled
              ? 'Off'
              : blocked
                ? blocked
                : phase === 'loading'
                  ? 'Loading engine (1.8 MB)…'
                  : analysis.depth
                    ? `Depth ${analysis.depth}${running && analysis.depth < target ? ` of ${target}` : ''}${analysis.status === 'complete' ? ', done' : ''}${analysis.nps ? `, ${Math.round(analysis.nps / 1000).toLocaleString('en')}k nodes/s` : ''}`
                    : 'Starting…'}
          </p>
        </div>
        <IconButton label="Engine settings" icon={SlidersHorizontal} active={open} onClick={() => setOpen((value) => !value)} aria-expanded={open} />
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
          <div className="grid grid-cols-[6rem_1fr] items-center gap-3">
            <span className="text-muted">Lines</span>
            <Segmented
              label="Number of engine lines"
              value={settings.engineLines}
              onChange={(engineLines) => update({ engineLines })}
              options={[1, 2, 3, 4, 5].map((value) => ({ value, label: String(value) }))}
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
      {enabled && !blocked && !error && (
        <ol className="divide-y divide-line/60 border-t border-line" aria-label="Engine lines" data-testid="engine-lines">
          {Array.from({ length: settings.engineLines }, (_, index) => {
            const line = analysis.lines[index]
            if (!line) {
              if (!running) return null
              return (
                <li key={index} className="flex h-9 items-center px-3">
                  <Skeleton className="h-3.5 w-full" />
                </li>
              )
            }
            const sans = lineToSan(fen, line.pv, 9)
            return (
              <li key={index}>
                <button
                  type="button"
                  onClick={() => line.pv[0] && playMove(fen, line.pv[0]) && onPlay(line.pv[0])}
                  title={`Play ${sans[0] ?? ''}. Line: ${numberedLine(fen, sans)}`}
                  className="flex h-9 w-full items-center gap-3 px-3 text-left transition-colors hover:bg-raised"
                >
                  <span
                    className={cx('w-14 shrink-0 rounded-md px-1 py-0.5 text-center font-mono text-[0.8125rem] font-bold')}
                    style={
                      (line.score.kind === 'cp' ? line.score.cp >= 0 : line.score.winner === 'w')
                        ? { background: 'var(--eval-white)', color: '#16191f', boxShadow: 'inset 0 0 0 1px var(--line-strong)' }
                        : { background: 'var(--eval-black)', color: '#f8fafc' }
                    }
                  >
                    {formatScore(line.score)}
                  </span>
                  <span className="truncate font-mono text-[0.8125rem] text-muted">
                    <strong className="text-text">{numberedLine(fen, sans.slice(0, 1))}</strong> {numberedLine(fen, sans).slice(numberedLine(fen, sans.slice(0, 1)).length)}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
