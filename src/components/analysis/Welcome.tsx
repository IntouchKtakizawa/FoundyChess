import { Cpu, FolderOpen, Grid3x3, ScanSearch, type LucideIcon } from 'lucide-react'
import { Button, IconTile, type Hue } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'

/** What fills the move list before there is a move: says what Analyze and Game review do, and how to start either. */
export function AnalysisWelcome({ onOpen, onSetup }: { onOpen: () => void; onSetup: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-4 text-center">
      <EmptyArt kind="analysis" className="h-14 [@media(max-height:56rem)]:hidden" />
      <div>
        <p className="display text-lg">The board is yours</p>
        <p className="mx-auto mt-1 max-w-xs text-sm text-muted">Play a move, open a game or set up a position.</p>
      </div>
      {/* The actions come first after the heading, so a short window never cuts them off. */}
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="primary" icon={FolderOpen} onClick={onOpen}>
          Open a game
        </Button>
        <Button icon={Grid3x3} onClick={onSetup}>
          Set up a position
        </Button>
      </div>
      <ul className="grid w-full gap-2 text-left">
        <Tool icon={Cpu} hue="analysis" title="Analyze" text="Stockfish reads the position and keeps its best lines current as you move." />
        <Tool icon={ScanSearch} hue="report" title="Game review" text="Grades every move of a game, scores both sides and finds turning points." />
      </ul>
    </div>
  )
}

function Tool({ icon, hue, title, text }: { icon: LucideIcon; hue: Hue; title: string; text: string }) {
  return (
    <li className="flex gap-3 rounded-lg border border-line p-3">
      <IconTile icon={icon} hue={hue} />
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-[0.8125rem] text-muted">{text}</p>
      </div>
    </li>
  )
}
