import { useId, useState } from 'react'
import { cx } from '@/utils'

/** Typed moves: the quickest input for keyboard and screen-reader users. */
export function MoveInput({ onMove, disabled, className }: { onMove: (move: string) => boolean; disabled?: boolean; className?: string }) {
  const id = useId()
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)
  return (
    <form
      className={cx('move-entry flex min-w-0 flex-wrap items-center gap-2', className)}
      onSubmit={(event) => {
        event.preventDefault()
        if (!value.trim()) return
        const accepted = onMove(value.trim())
        setInvalid(!accepted)
        if (accepted) setValue('')
      }}
    >
      <label htmlFor={id} className="shrink-0 text-sm text-muted">
        Type a move
      </label>
      <input
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          setValue(event.target.value)
          setInvalid(false)
        }}
        placeholder="Nf3 or e2e4"
        autoComplete="off"
        autoCapitalize="off"
        enterKeyHint="go"
        spellCheck={false}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
        className="pointer-coarse:min-h-11 field max-w-36 py-1.5 font-mono text-sm aria-invalid:border-blunder"
      />
      {invalid && (
        <span id={`${id}-error`} role="alert" className="text-sm text-blunder">
          Not legal here
        </span>
      )}
    </form>
  )
}
