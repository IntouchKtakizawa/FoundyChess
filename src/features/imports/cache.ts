/**
 * Answers from the game sites, remembered for a short time so that going back and forth does not
 * send the same request again. Kept in memory only, limited in number and age. Failures are not kept.
 */
interface Entry {
  value: unknown
  at: number
}

const LIMIT = 24
const entries = new Map<string, Entry>()

export const MINUTE = 60_000

/** Lists the parts that make an answer what it is. Never pass a token: whether there is one is enough. */
export const cacheKey = (...parts: (string | number | boolean | undefined)[]): string => JSON.stringify(parts)

export async function remembered<T>(key: string, maxAge: number, load: () => Promise<T>, now: () => number = Date.now): Promise<T> {
  const known = entries.get(key)
  entries.delete(key)
  if (known && now() - known.at < maxAge) {
    // Set again, so that the entry used longest ago is the first to go.
    entries.set(key, known)
    return known.value as T
  }
  const value = await load()
  entries.set(key, { value, at: now() })
  while (entries.size > LIMIT) entries.delete(entries.keys().next().value!)
  return value
}

/** Forgets everything. Called when a Lichess account is connected or disconnected. */
export const clearImportCache = (): void => entries.clear()
