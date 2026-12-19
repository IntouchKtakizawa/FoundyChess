import type { ReactNode } from 'react'

/** Board on the left, instructions on the right. Shared by every exercise. */
export function ExerciseLayout({ board, children }: { board: ReactNode; children: ReactNode }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,23rem)]">
      <div className="mx-auto w-full min-w-0 lg:max-w-[calc(100dvh-13rem)]">{board}</div>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

export function Verdict({ success, children }: { success: boolean; children: ReactNode }) {
  return <p className={`display text-xl ${success ? 'text-best' : 'text-blunder'}`}>{children}</p>
}
