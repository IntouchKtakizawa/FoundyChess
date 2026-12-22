import { ArrowUpRight, Cpu, Import, ScanSearch } from 'lucide-react'
import { Link } from 'react-router'
import { buttonClass } from '@/components/ui'

export function GuestSteps() {
  return (
    <section className="welcome">
      <p className="eyebrow flex items-center gap-2 text-accent-text">
        <Cpu size={16} aria-hidden /> On-device analysis
      </p>
      <h1 className="display">Find out where your games are <span>decided</span></h1>
      <p className="max-w-[47ch] text-muted">
        Import from Lichess, Chess.com or a PGN. Stockfish grades each move and shows you a stronger line.
        Your games stay in this browser unless you sync them.
      </p>
      <div className="welcome-actions">
        <Link to="/import" className={buttonClass('primary', 'lg')}><Import size={17} aria-hidden /> Import games</Link>
        <Link to="/analysis" className={buttonClass('secondary', 'lg')}><ScanSearch size={17} aria-hidden /> Quick analysis</Link>
      </div>
      <Link to="/training" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-accent-text">
        Practice mistakes from your reviews <ArrowUpRight size={15} aria-hidden />
      </Link>
    </section>
  )
}
