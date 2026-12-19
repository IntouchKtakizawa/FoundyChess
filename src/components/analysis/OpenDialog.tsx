import { FileUp } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Button, Modal, Notice } from '@/components/ui'
import { parsePgn, splitPgn } from '@/features/chess/pgn'
import { checkFen } from '@/features/chess/position'
import { createTree, type GameTree } from '@/features/chess/tree'
import { errorMessage } from '@/utils'

/** Opens whatever was pasted: a FEN or a PGN. The user does not have to say which. */
export function readGameText(text: string): GameTree {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('Paste a PGN or a FEN first.')
  if (/^[1-8pnbrqkPNBRQK]+(\/[1-8pnbrqkPNBRQK]+){7}(\s|$)/.test(trimmed)) {
    const check = checkFen(trimmed)
    if (!check.ok) throw new Error(check.error)
    return createTree(check.fen)
  }
  const games = splitPgn(trimmed)
  if (games.length > 1) throw new Error(`This text contains ${games.length} games. Use Import games to add them all to your library.`)
  return parsePgn(games[0] ?? '')
}

export function OpenDialog({ open, onClose, onLoad }: { open: boolean; onClose: () => void; onLoad: (tree: GameTree) => void }) {
  const id = useId()
  const file = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const load = (value: string) => {
    try {
      onLoad(readGameText(value))
      setText('')
      setError(null)
      onClose()
    } catch (reason) {
      setError(errorMessage(reason))
    }
  }
  return (
    <Modal
      open={open}
      title="Open a game or position"
      onClose={onClose}
      footer={
        <>
          <Button icon={FileUp} onClick={() => file.current?.click()}>
            Choose file
          </Button>
          <Button variant="primary" onClick={() => load(text)}>
            Open
          </Button>
        </>
      }
    >
      <label htmlFor={id} className="mb-1.5 block text-sm text-muted">
        Paste a PGN or a FEN
      </label>
      <textarea
        id={id}
        rows={8}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          setError(null)
        }}
        spellCheck={false}
        placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5"
        className="field resize-y font-mono text-[0.8125rem]"
      />
      <input
        ref={file}
        type="file"
        accept=".pgn,.txt,.fen"
        className="hidden"
        onChange={async (event) => {
          const chosen = event.target.files?.[0]
          event.target.value = ''
          if (chosen) load(await chosen.text())
        }}
      />
      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
    </Modal>
  )
}
