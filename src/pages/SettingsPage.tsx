import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { ChessBoard } from '@/components/board/ChessBoard'
import { PIECES } from '@/components/board/pieces'
import { Button, ConfirmModal, PageHeader, Section, Segmented, Switch } from '@/components/ui'
import { useStore } from '@/contexts/AccountContext'
import { BOARD_THEMES, PIECE_SETS, type BoardTheme, type PieceSet, type ThemeChoice } from '@/contexts/settings'
import { useSettings } from '@/contexts/SettingsContext'
import { useToast } from '@/contexts/ToastContext'
import { REVIEW_PRESETS } from '@/features/analysis/review'
import { deviceProfile } from '@/features/engine/device'
import type { ReviewDepth } from '@/types'
import { exportBackup, importBackup } from '@/services/backup'
import { assetUrl, cx, dayKey, errorMessage, plural } from '@/utils'

const PREVIEW = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5'

export default function SettingsPage() {
  const { settings, update, reset } = useSettings()
  const store = useStore()
  const notify = useToast()
  const [confirm, setConfirm] = useState(false)
  const device = deviceProfile()
  const file = useRef<HTMLInputElement>(null)
  const download = async () => {
    const url = URL.createObjectURL(new Blob([await exportBackup(store)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `foundychess-backup-${dayKey()}.json`
    link.click()
    URL.revokeObjectURL(url)
  }
  const restore = async (input: HTMLInputElement) => {
    const chosen = input.files?.[0]
    input.value = ''
    if (!chosen) return
    try {
      const count = await importBackup(store, await chosen.text())
      notify(count ? `${plural(count, 'record')} restored` : 'Everything in this backup is already here')
    } catch (error) {
      notify(errorMessage(error), { tone: 'error' })
    }
  }
  return (
    <>
      <PageHeader title="Settings" intro="Changes are saved at once." />
      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="space-y-8">
          <Section title="Appearance">
            <div className="panel divide-y divide-line px-4">
              <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="text-sm font-medium">Theme</span>
                <Segmented<ThemeChoice>
                  label="Theme"
                  value={settings.theme}
                  onChange={(theme) => update({ theme })}
                  options={[
                    { value: 'dark', label: 'Dark' },
                    { value: 'light', label: 'Light' },
                    { value: 'system', label: 'System' },
                  ]}
                />
              </div>
              <fieldset className="py-3">
                <legend className="sr-only">Board</legend>
                <p aria-hidden className="mb-2 text-sm font-medium">Board</p>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={settings.board === key}
                      onClick={() => update({ board: key })}
                      className={cx('rounded-md border p-1.5 text-center text-[0.8125rem]', settings.board === key ? 'border-accent font-semibold' : 'border-line hover:border-line-strong')}
                    >
                      <span aria-hidden className="mx-auto grid size-14 grid-cols-2 overflow-hidden rounded-sm">
                        {[0, 1, 1, 0].map((dark, index) => (
                          <span key={index} style={{ background: dark ? BOARD_THEMES[key].dark : BOARD_THEMES[key].light }} />
                        ))}
                      </span>
                      <span className="mt-1 block">{BOARD_THEMES[key].label}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="py-3">
                <legend className="sr-only">Pieces</legend>
                <p aria-hidden className="mb-2 text-sm font-medium">Pieces</p>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(PIECE_SETS) as PieceSet[]).map((key) => {
                    const [King, Knight] = [PIECES[key].wK!, PIECES[key].bN!]
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={settings.pieces === key}
                        onClick={() => update({ pieces: key })}
                        className={cx('rounded-md border p-1.5 text-[0.8125rem]', settings.pieces === key ? 'border-accent font-semibold' : 'border-line hover:border-line-strong')}
                      >
                        <span aria-hidden className="flex rounded-sm bg-[#aab2be]">
                          <span className="size-11">
                            <King />
                          </span>
                          <span className="size-11">
                            <Knight />
                          </span>
                        </span>
                        <span className="mt-1 block">{PIECE_SETS[key]}</span>
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            </div>
          </Section>

          <Section title="Board behavior">
            <div className="panel divide-y divide-line px-4">
              <Switch label="Show legal moves" checked={settings.showLegalMoves} onChange={(showLegalMoves) => update({ showLegalMoves })} />
              <Switch label="Show coordinates" checked={settings.showCoordinates} onChange={(showCoordinates) => update({ showCoordinates })} />
              <Switch label="Animate moves" checked={settings.animateMoves} onChange={(animateMoves) => update({ animateMoves })} />
              <Switch label="Celebration effects" hint="The Shiba burst for brilliant moves." checked={settings.celebrationEffects} onChange={(celebrationEffects) => update({ celebrationEffects })} />
              <Switch label="Always promote to a queen" hint="Skips the piece choice. You can still type e8=N." checked={settings.autoQueen} onChange={(autoQueen) => update({ autoQueen })} />
            </div>
          </Section>

          <Section title="Engine on this device">
            <div className="panel divide-y divide-line px-4">
              {device.lowPower && (
                <p className="py-3 text-sm text-muted">This device reports limited memory or few processor cores, so lighter defaults were chosen.</p>
              )}
              <label className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="block text-sm font-medium">Live analysis depth</span>
                  <span className="block text-[0.8125rem] text-muted">Higher is stronger and uses more battery.</span>
                </span>
                <span className="flex items-center gap-3">
                  <input type="range" min={6} max={30} value={settings.engineDepth} onChange={(event) => update({ engineDepth: Number(event.target.value) })} className="w-40 accent-accent" />
                  <span className="w-6 text-right font-mono text-sm">{settings.engineDepth}</span>
                </span>
              </label>
              <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="block text-sm font-medium">Memory</span>
                  <span className="block text-[0.8125rem] text-muted">Hash table for live analysis. Reviews always use 16 MB.</span>
                </span>
                <Segmented
                  label="Engine memory"
                  value={settings.engineHash}
                  onChange={(engineHash) => update({ engineHash })}
                  options={[16, 32, 64, 128].map((value) => ({ value, label: `${value} MB` }))}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="block text-sm font-medium">Game review</span>
                  <span className="block text-[0.8125rem] text-muted">{REVIEW_PRESETS[settings.reviewDepth].hint}</span>
                </span>
                <Segmented
                  label="Game review depth"
                  value={settings.reviewDepth}
                  onChange={(reviewDepth) => update({ reviewDepth })}
                  options={(Object.keys(REVIEW_PRESETS) as ReviewDepth[]).map((value) => ({ value, label: REVIEW_PRESETS[value].label }))}
                />
              </div>
            </div>
          </Section>

          <Section title="Data">
            <div className="panel mb-3 flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="max-w-md text-sm text-muted">A backup file holds your games, reviews, puzzle history and repertoire. Restoring adds what is missing and never removes anything.</p>
              <div className="flex flex-wrap gap-2">
                <Button icon={Download} onClick={() => void download()}>
                  Save backup
                </Button>
                <Button icon={Upload} onClick={() => file.current?.click()}>
                  Restore backup
                </Button>
                <input ref={file} type="file" accept="application/json,.json" aria-label="Backup file" className="sr-only" tabIndex={-1} onChange={(event) => void restore(event.currentTarget)} />
              </div>
            </div>
            <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="max-w-md text-sm text-muted">Reset returns every setting on this page to its default. Games and progress stay.</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={reset}>Reset settings</Button>
                <Button variant="danger" onClick={() => setConfirm(true)}>
                  Delete data on this device
                </Button>
              </div>
            </div>
          </Section>

          <Section title="About">
            <div className="panel space-y-2 p-4 text-sm text-muted">
              <p>FoundyChess {import.meta.env.APP_VERSION} by DevFoundy. Developed by Intouch Kenta Takizawa.</p>
              <p>
                Free software under the <a className="link" href={assetUrl('engine/COPYING.txt')}>GNU General Public License 3.0</a>. The <a className="link" href="https://github.com/IntouchKtakizawa/FoundyChess">source code</a> is public.
              </p>
              <p>
                Analysis by <a className="link" href={assetUrl('engine/NOTICE.txt')}>Stockfish 19</a>, also GPL-3.0. Opening names and puzzles come from the public-domain Lichess data sets. FoundyChess is not affiliated with Lichess or Chess.com.
              </p>
            </div>
          </Section>
        </div>
        <div className="lg:sticky lg:top-7">
          <p className="mb-2.5 flex min-h-8 items-center font-semibold">Preview</p>
          <ChessBoard fen={PREVIEW} lastMove={{ from: 'f8', to: 'c5' }} label="Preview board" />
        </div>
      </div>
      <ConfirmModal
        open={confirm}
        title="Delete all data on this device?"
        confirmLabel="Delete data"
        onClose={() => setConfirm(false)}
        onConfirm={() => void store.clear().then(() => notify('Data deleted from this device'))}
      >
        This removes your games, reviews, puzzle history and repertoire from this browser. It cannot be undone. Data in a signed-in account stays in the cloud and will download again.
      </ConfirmModal>
    </>
  )
}
