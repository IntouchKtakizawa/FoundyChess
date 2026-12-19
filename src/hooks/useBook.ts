import { useEffect, useState } from 'react'
import { loadBook, type OpeningBook } from '@/features/openings/book'
import { errorMessage } from '@/utils'

export function useBook(enabled = true) {
  const [book, setBook] = useState<OpeningBook | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let live = true
    setError(null)
    loadBook().then(
      (value) => live && setBook(value),
      (reason: unknown) => live && setError(errorMessage(reason)),
    )
    return () => {
      live = false
    }
  }, [attempt, enabled])
  return { book, error, retry: () => setAttempt((value) => value + 1) }
}
