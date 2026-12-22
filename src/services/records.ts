import type { Collections, Kind } from './store'

type Check = (value: unknown) => boolean
const text: Check = (value) => typeof value === 'string'
const number: Check = (value) => typeof value === 'number' && Number.isFinite(value)
const flag: Check = (value) => typeof value === 'boolean'
const list: Check = (value) => Array.isArray(value)
const texts: Check = (value) => Array.isArray(value) && value.every(text)
const object: Check = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const side: Check = (value) => value === 'w' || value === 'b'

const move: Check = (value) => {
  const item = value as Record<string, unknown>
  return object(value) && number(item.ply) && side(item.side) && text(item.san) && text(item.uci) && text(item.fenBefore) && text(item.fenAfter) && object(item.score) && number(item.loss) && text(item.classification) && texts(item.bestLine) && texts(item.replyLine)
}

/** The fields each page relies on. Optional fields may be missing. */
const REQUIRED: Record<Kind, Record<string, Check>> = {
  games: { pgn: text, white: text, black: text, result: text, playedAt: number, speed: text, source: text, plies: number, userSide: (value) => value === null || side(value) },
  reviews: { gameId: text, depth: number, startScore: object, critical: list, moves: (value) => Array.isArray(value) && value.every(move) },
  attempts: { puzzleId: text, puzzleRating: number, themes: texts, solved: flag, usedHint: flag, rated: flag, levelAfter: number, mode: text, attemptedAt: number },
  repertoire: { side, name: text, moves: texts, box: number, dueAt: number },
  sessions: { kind: text, refId: text, success: flag, at: number },
  meta: { value: object },
}

/**
 * Checks a record that came from outside this browser: the cloud or a backup file.
 * A damaged record is dropped, because one bad entry must not break a whole page.
 */
export function sanitizeRecord<K extends Kind>(kind: K, value: unknown): Collections[K] | null {
  if (!object(value)) return null
  const record = value as Record<string, unknown>
  // The same limits as firestore.rules, so that a restored record can also be uploaded.
  if (typeof record.id !== 'string' || !record.id || record.id.length > 200) return null
  if (!Number.isSafeInteger(record.updatedAt) || (record.updatedAt as number) <= 0) return null
  if (record.deleted === true) return { id: record.id, updatedAt: record.updatedAt, deleted: true } as Collections[K]
  for (const [key, check] of Object.entries(REQUIRED[kind])) if (!check(record[key])) return null
  // Links are rendered as they are, so only web addresses are allowed.
  if (record.url !== undefined && !(typeof record.url === 'string' && record.url.startsWith('https://'))) {
    const { url: _, ...rest } = record
    return rest as unknown as Collections[K]
  }
  return record as unknown as Collections[K]
}
