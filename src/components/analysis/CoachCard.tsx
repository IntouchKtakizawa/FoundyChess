import { MessageCircleQuestion } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { coach } from '@/features/coach/remoteCoach'
import { QUESTION_TEXT, type CoachAnswer, type CoachFacts, type CoachQuestion } from '@/features/coach/types'
import { cx } from '@/utils'

/** Explains the current move from engine facts. Opens with the most useful question answered. */
export function CoachCard({ facts }: { facts: CoachFacts }) {
  const questions = useMemo(() => coach.questions(facts), [facts])
  const [picked, setPicked] = useState<CoachQuestion | null>(null)
  const [answer, setAnswer] = useState<CoachAnswer | null>(null)
  const question = picked && questions.includes(picked) ? picked : questions[0]!

  useEffect(() => {
    const controller = new AbortController()
    coach.ask(question, facts, controller.signal).then(
      (value) => !controller.signal.aborted && setAnswer(value),
      () => {},
    )
    return () => controller.abort()
  }, [facts, question])

  return (
    <section aria-label="Explanation" data-testid="coach" className="border-t border-line p-3">
      <div className="mb-2 flex flex-wrap gap-1.5">
        {questions.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={item === question}
            onClick={() => setPicked(item)}
            className={cx(
              'rounded-full border px-2.5 py-1 text-[0.8125rem]',
              item === question ? 'border-accent bg-accent-soft font-medium' : 'border-line-strong text-muted hover:text-text',
            )}
          >
            {QUESTION_TEXT[item](facts)}
          </button>
        ))}
      </div>
      <div className="flex gap-2.5 text-sm" aria-live="polite">
        <MessageCircleQuestion size={17} aria-hidden className="mt-0.5 shrink-0 text-muted" />
        <div className="space-y-1.5">
          {answer?.text.map((part) => <p key={part}>{part}</p>)}
          {answer && (
            <p className="text-[0.75rem] text-faint">
              {answer.origin === 'engine-rules' ? 'Written from Stockfish results by fixed rules, not by a language model.' : 'Written by a language model from Stockfish results.'}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
