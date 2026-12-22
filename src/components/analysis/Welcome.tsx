import { FolderOpen, Grid3x3 } from 'lucide-react'
import { Button } from '@/components/ui'

/** Keep the two start actions within reach even on a short laptop display. */
export function AnalysisWelcome({ onOpen, onSetup }: { onOpen: () => void; onSetup: () => void }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 px-3 py-5 text-center">
      <div>
        <p className="text-lg font-semibold">Start a line</p>
        <p className="mx-auto mt-1 max-w-64 text-sm text-muted">Play a move to start exploring, or load a game for review.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="primary" icon={FolderOpen} onClick={onOpen}>Open a game</Button>
        <Button icon={Grid3x3} onClick={onSetup}>Set up a position</Button>
      </div>
      <dl className="hidden flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted lg:flex">
        <div className="flex items-center gap-1"><dt>Navigate</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd></div>
        <div className="flex items-center gap-1"><dt>Flip</dt><dd><kbd>F</kbd></dd></div>
        <div className="flex items-center gap-1"><dt>Engine</dt><dd><kbd>E</kbd></dd></div>
      </dl>
    </div>
  )
}
