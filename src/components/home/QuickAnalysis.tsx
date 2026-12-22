import { Import, SquareDashed } from 'lucide-react'
import { useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, buttonClass } from '@/components/ui'
import { useStore } from '@/contexts/AccountContext'
import { importGames } from '@/features/imports/save'
import { errorMessage } from '@/utils'
import { readQuickInput } from './quickInput'

/** Paste a position or a game and go straight to analysis, or open the board or the importer. `compact` is one bare row. */
export function QuickAnalysis({ compact }: { compact?: boolean }) {
  const store = useStore()
  const navigate = useNavigate()
  const id = useId()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const open = async () => {
    const input = readQuickInput(text)
    if (input.kind === 'error') return setError(input.message)
    setError(null)
    if (input.kind === 'fen') return void navigate(`/analysis?fen=${encodeURIComponent(input.fen)}`)
    setBusy(true)
    try {
      // A game already in the library is not added again; its id comes back all the same.
      const { ids } = await importGames(store, [{ source: 'pgn', tree: input.tree, userSide: null }])
      void navigate(`/analysis?game=${encodeURIComponent(ids[0]!)}`)
    } catch (failure) {
      setError(errorMessage(failure))
      setBusy(false)
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void open()
  }
  // Enter opens, as in a single-line field. Shift+Enter still breaks the line.
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey && !text.includes('\n')) {
      event.preventDefault()
      void open()
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className={compact ? undefined : 'panel p-3 sm:p-4'} data-testid="quick-analysis">
      <h2 id={`${id}-title`} className="sr-only">
        Quick analysis
      </h2>
      <form onSubmit={submit} className="flex flex-wrap items-start gap-2">
        <label htmlFor={id} className="sr-only">
          Paste a FEN or PGN
        </label>
        <textarea
          id={id}
          rows={1}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setError(null)
          }}
          onKeyDown={onKey}
          spellCheck={false}
          placeholder="Paste a FEN or PGN"
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-hint`}
          className="field min-h-10 min-w-0 flex-1 basis-56 resize-y py-2 font-mono text-[0.8125rem] pointer-coarse:min-h-[44px]"
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" busy={busy}>
            Analyse
          </Button>
          <Link to="/analysis" className={buttonClass('secondary', 'md')}>
            <SquareDashed size={16} aria-hidden />
            Open board
          </Link>
          <Link to="/import" className={buttonClass('secondary', 'md')}>
            <Import size={16} aria-hidden />
            Import
          </Link>
        </div>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-blunder">
          {error}
        </p>
      )}
      <p id={`${id}-hint`} className={compact ? 'sr-only' : 'mt-1.5 text-[0.8125rem] text-muted'}>
        A FEN opens on the board. A PGN game is saved to your library, then opened.
      </p>
    </section>
  )
}
