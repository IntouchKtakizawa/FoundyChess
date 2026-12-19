import { engineCoach } from './engineCoach'
import { unsupportedMoves } from './grounding'
import type { CoachAnswer, CoachProvider } from './types'

/**
 * Optional language-model coach. `endpoint` is a server owned by the operator that
 * holds the model API key, so no key ever reaches the browser. See docs/COACH.md.
 * Replies that name moves the engine did not supply are discarded.
 */
export function createRemoteCoach(endpoint: string, request: typeof fetch = fetch): CoachProvider {
  return {
    id: 'remote',
    questions: engineCoach.questions,
    async ask(question, facts, signal): Promise<CoachAnswer> {
      const fallback = () => engineCoach.ask(question, facts, signal)
      try {
        const response = await request(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version: 1, question, facts }),
          signal,
        })
        if (!response.ok) return fallback()
        const body = (await response.json()) as { text?: unknown }
        if (!Array.isArray(body.text) || !body.text.length || !body.text.every((part) => typeof part === 'string')) return fallback()
        const text = body.text as string[]
        if (unsupportedMoves(text.join(' '), facts).length) return fallback()
        return { text, origin: 'language-model' }
      } catch (error) {
        if (signal?.aborted) throw error
        return fallback()
      }
    },
  }
}

export const coach: CoachProvider = import.meta.env.VITE_COACH_ENDPOINT
  ? createRemoteCoach(import.meta.env.VITE_COACH_ENDPOINT)
  : engineCoach
