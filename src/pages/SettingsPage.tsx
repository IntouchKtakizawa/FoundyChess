import { Cpu, Database, Download, Info, Keyboard, Palette, ToggleRight, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { TOUCH } from '@/components/layout/touch'
import { Appearance } from '@/components/settings/Appearance'
import { Shortcuts } from '@/components/settings/Shortcuts'
import { SettingsSection, type SectionDef } from '@/components/settings/SettingsSection'
import { SideIndex } from '@/components/settings/SideIndex'
import { Button, ConfirmModal, PageHeader, Segmented, Switch } from '@/components/ui'
import { useStore } from '@/contexts/AccountContext'
import { useSettings } from '@/contexts/SettingsContext'
import { useToast } from '@/contexts/ToastContext'
import { REVIEW_PRESETS } from '@/features/analysis/review'
import { deviceProfile } from '@/features/engine/device'
import type { ReviewDepth } from '@/types'
import { exportBackup, importBackup } from '@/services/backup'
import { assetUrl, cx, dayKey, errorMessage, plural } from '@/utils'

const SECTIONS = [
  { id: 'appearance', title: 'Appearance', note: 'Theme, board and pieces', icon: Palette },
  { id: 'behavior', title: 'Board behavior', note: 'How moves are shown, heard and entered', icon: ToggleRight },
  { id: 'engine', title: 'Engine and analysis', note: 'Stockfish on this device', icon: Cpu },
  { id: 'shortcuts', title: 'Keyboard shortcuts', note: 'Keys that work today', icon: Keyboard },
  { id: 'data', title: 'Data', note: 'Backup, reset and delete', icon: Database },
  { id: 'about', title: 'About', note: 'Version and licences', icon: Info },
] as const satisfies readonly SectionDef[]
const [APPEARANCE, BEHAVIOR, ENGINE, SHORTCUTS, DATA, ABOUT] = SECTIONS

/** A named choice with its explanation on the left and the control on the right, or below it on phones. */
function Choice({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-[0.8125rem] text-muted">{hint}</span>
      </span>
      <div className={cx('max-w-full max-sm:w-full', TOUCH)}>{children}</div>
    </div>
  )
}

export default function SettingsPage() {
  const { settings, update, reset } = useSettings()
  const store = useStore()
  const notify = useToast()
  const [confirm, setConfirm] = useState(false)
  // Counts resets, so that a look still being tried is dropped with the saved one.
  const [resets, setResets] = useState(0)
  const device = deviceProfile()
  const file = useRef<HTMLInputElement>(null)
  const { hash } = useLocation()
  // Links such as /settings#data arrive before this page exists, so it scrolls there itself.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.()
  }, [hash])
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
      <PageHeader title="Settings" intro="A new board or piece set is previewed first. Everything else changes at once." />
      <div className="grid items-start gap-x-8 gap-y-6 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <SideIndex sections={SECTIONS} />
        <div className="min-w-0 max-w-4xl space-y-9">
          <SettingsSection def={APPEARANCE}>
            <Appearance key={resets} />
          </SettingsSection>

          <SettingsSection def={BEHAVIOR}>
            <div className="panel divide-y divide-line px-4 max-lg:[&>label]:min-h-[44px]">
              <Switch label="Show legal moves" checked={settings.showLegalMoves} onChange={(showLegalMoves) => update({ showLegalMoves })} />
              <Switch label="Show coordinates" hint="On full-size boards. Small previews never show them." checked={settings.showCoordinates} onChange={(showCoordinates) => update({ showCoordinates })} />
              <Switch label="Animate moves" checked={settings.animateMoves} onChange={(animateMoves) => update({ animateMoves })} />
              <Choice title="Animation speed" hint={settings.animateMoves && !settings.reduceMotion ? 'How quickly a piece travels to its square.' : 'Has no effect while animation is off.'}>
                <Segmented
                  label="Animation speed"
                  value={settings.animationSpeed}
                  onChange={(animationSpeed) => update({ animationSpeed })}
                  options={[
                    { value: 'fast', label: 'Fast' },
                    { value: 'normal', label: 'Normal' },
                    { value: 'slow', label: 'Slow' },
                  ]}
                />
              </Choice>
              <Switch label="Reduce motion" hint="Turns movement off even if your system does not ask for it." checked={settings.reduceMotion} onChange={(reduceMotion) => update({ reduceMotion })} />
              <Switch label="Move sounds" hint="A short sound for moves, captures and checks." checked={settings.soundEffects} onChange={(soundEffects) => update({ soundEffects })} />
              <Switch label="Celebration effects" hint="The Shiba burst for brilliant moves." checked={settings.celebrationEffects} onChange={(celebrationEffects) => update({ celebrationEffects })} />
              <Switch label="Always promote to a queen" hint="Skips the piece choice. You can still type e8=N." checked={settings.autoQueen} onChange={(autoQueen) => update({ autoQueen })} />
            </div>
          </SettingsSection>

          <SettingsSection def={ENGINE}>
            <div className="panel divide-y divide-line px-4">
              {device.lowPower && <p className="py-3 text-sm text-muted">This device reports limited memory or few processor cores, so lighter defaults were chosen.</p>}
              <label className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="block text-sm font-medium">Live analysis depth</span>
                  <span className="block text-[0.8125rem] text-muted">Higher is stronger and uses more battery.</span>
                </span>
                <span className="flex items-center gap-3 max-sm:w-full">
                  <input type="range" min={6} max={30} value={settings.engineDepth} onChange={(event) => update({ engineDepth: Number(event.target.value) })} className="min-h-[44px] min-w-0 flex-1 accent-accent sm:w-40" />
                  <span className="stat-num w-8 text-right text-lg">{settings.engineDepth}</span>
                </span>
              </label>
              <Choice title="Time limit" hint="Stops a search early, however deep it is.">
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
              </Choice>
              <Choice title="Engine lines" hint="How many candidate moves are listed.">
                <Segmented label="Number of engine lines" value={settings.engineLines} onChange={(engineLines) => update({ engineLines })} options={[1, 2, 3, 4, 5].map((value) => ({ value, label: String(value) }))} />
              </Choice>
              <Choice title="Memory" hint="Hash table for live analysis. Reviews always use 16 MB.">
                <Segmented label="Engine memory" value={settings.engineHash} onChange={(engineHash) => update({ engineHash })} options={[16, 32, 64, 128].map((value) => ({ value, label: `${value} MB` }))} />
              </Choice>
              <Switch label="Best move arrow" hint="Draws the engine's preferred move on the analysis board." checked={settings.showBestMove} onChange={(showBestMove) => update({ showBestMove })} />
              <Choice title="Game review" hint={REVIEW_PRESETS[settings.reviewDepth].hint}>
                <Segmented
                  label="Game review depth"
                  value={settings.reviewDepth}
                  onChange={(reviewDepth) => update({ reviewDepth })}
                  options={(Object.keys(REVIEW_PRESETS) as ReviewDepth[]).map((value) => ({ value, label: REVIEW_PRESETS[value].label }))}
                />
              </Choice>
            </div>
          </SettingsSection>

          <SettingsSection def={SHORTCUTS}>
            <Shortcuts />
          </SettingsSection>

          <SettingsSection def={DATA}>
            <div className="panel mb-3 flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="max-w-md text-sm text-muted">A backup file holds your games, reviews, puzzle history and repertoire. Restoring adds what is missing and never removes anything.</p>
              <div className={cx('flex flex-wrap gap-2', TOUCH)}>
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
              <div className={cx('flex flex-wrap gap-2', TOUCH)}>
                <Button
                  onClick={() => {
                    reset()
                    setResets((count) => count + 1)
                  }}
                >
                  Reset settings
                </Button>
                <Button variant="danger" onClick={() => setConfirm(true)}>
                  Delete data on this device
                </Button>
              </div>
            </div>
          </SettingsSection>

          <SettingsSection def={ABOUT}>
            <div className="panel space-y-2 p-4 text-sm text-muted">
              <p>FoundyChess {import.meta.env.APP_VERSION} by DevFoundy. Developed by Intouch Kenta Takizawa.</p>
              <p>
                Free software under the <a className="link" href={assetUrl('engine/COPYING.txt')}>GNU General Public License 3.0</a>. The <a className="link" href="https://github.com/IntouchKtakizawa/FoundyChess">source code</a> is public.
              </p>
              <p>
                Analysis by <a className="link" href={assetUrl('engine/NOTICE.txt')}>Stockfish 19</a>, also GPL-3.0. Opening names and puzzles come from the public-domain Lichess data sets. FoundyChess is not affiliated with Lichess or Chess.com.
              </p>
              <p>
                Chess pieces are by Colin M.L. Burnett, Maxime Chupin, Armando Hernandez Marroquin, Alexis Luengas and RhosGFX. <a className="link" href={assetUrl('licenses/pieces.txt')}>Piece licences</a>.
              </p>
            </div>
          </SettingsSection>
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
