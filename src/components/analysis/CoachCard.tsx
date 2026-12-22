import { MessageCircleQuestion } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Commentary, CommentaryKind } from '@/features/analysis/commentary'
import type { AnalysisStatus } from '@/features/analysis/session'
import { coach } from '@/features/coach/remoteCoach'
import { QUESTION_TEXT, type CoachAnswer, type CoachFacts, type CoachQuestion } from '@/features/coach/types'
import { cx } from '@/utils'

const KIND_LABEL: Record<CommentaryKind, string> = {
  why: 'Why',
  does: 'Idea',
  material: 'Material',
  threat: 'Reply',
  alternative: 'Better',
  change: 'Position',
}

/**
 * Explains the move on the board as soon as it is judged, and answers follow-up questions.
 * Render it with the position as its key, so that a new move always opens with its own explanation.
 */
export function CoachCard({ facts, commentary, status, titled = false }: { facts: CoachFacts; commentary: Commentary | null; status: AnalysisStatus; /** The move and its class are already shown above. */ titled?: boolean }) {
  // The explanation above already says why, and names the better move or the sacrifice.
  const covered = commentary !== null && coach.id === 'engine-rules'
  const questions = useMemo(() => coach.questions(facts).filter((item) => !covered || item === 'plan'), [covered, facts])
  const [picked, setPicked] = useState<CoachQuestion | null>(null)
  const question = picked && questions.includes(picked) ? picked : null
  return (
    <section aria-label="Explanation" data-testid="coach" data-pending={commentary?.pending ?? false} className={titled ? 'px-3 pt-1.5 pb-3' : 'p-3'}>
      <div className="flex gap-2.5 text-sm" aria-live="polite">
        {!titled && <MessageCircleQuestion size={17} aria-hidden className="mt-0.5 shrink-0 text-muted" />}
        <div className="min-w-0 flex-1 space-y-1.5">
          {question || !commentary ? <Answer question={question ?? questions[0]!} facts={facts} /> : <MoveExplanation commentary={commentary} status={status} titled={titled} />}
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {questions.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={item === question}
            onClick={() => setPicked(item === question ? null : item)}
            className={cx(
              'rounded-full border px-2.5 py-1 text-[0.8125rem]',
              item === question ? 'border-accent bg-accent-soft font-medium' : 'border-line-strong text-muted hover:text-text',
            )}
          >
            {QUESTION_TEXT[item](facts)}
          </button>
        ))}
      </div>
    </section>
  )
}

function MoveExplanation({ commentary, status, titled }: { commentary: Commentary; status: AnalysisStatus; titled: boolean }) {
  return (
    <>
      <p className={titled ? 'sr-only' : 'font-semibold'}>{commentary.headline}</p>
      <dl className="grid grid-cols-[4.25rem_1fr] gap-x-2 gap-y-1">
        {commentary.points.map((point) => (
          <div key={point.kind} className="contents">
            <dt className="text-[0.8125rem] text-muted">{KIND_LABEL[point.kind]}</dt>
            <dd className="min-w-0 break-words">{point.text}</dd>
          </div>
        ))}
      </dl>
      {commentary.pending && <p className="text-muted">{PENDING[status]}</p>}
    </>
  )
}

const PENDING: Record<AnalysisStatus, string> = {
  searching: 'Stockfish is checking this move…',
  refining: 'Stockfish is checking this move…',
  off: 'Turn on the engine to have this move judged.',
  complete: 'The time limit stopped Stockfish too early to judge this move.',
  ended: 'The time limit stopped Stockfish too early to judge this move.',
  error: 'Stockfish stopped, so this move could not be judged.',
}

function Answer({ question, facts }: { question: CoachQuestion; facts: CoachFacts }) {
  const [answer, setAnswer] = useState<CoachAnswer | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    coach.ask(question, facts, controller.signal).then(
      (value) => !controller.signal.aborted && setAnswer(value),
      () => {},
    )
    return () => controller.abort()
  }, [facts, question])
  if (!answer) return null
  return (
    <>
      {answer.text.map((part) => (
        <p key={part}>{part}</p>
      ))}
      <p className="text-[0.75rem] text-faint">
        {answer.origin === 'engine-rules' ? 'Written from Stockfish results by fixed rules, not by a language model.' : 'Written by a language model from Stockfish results.'}
      </p>
    </>
  )
}
