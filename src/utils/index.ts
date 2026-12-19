export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

/** Small stable hash (FNV-1a, two lanes) for de-duplicating imports. Not for security. */
export function stableHash(text: string): string {
  let a = 0x811c9dc5
  let b = 0x1000193
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    a = Math.imul(a ^ code, 0x01000193)
    b = Math.imul(b ^ (code + i), 0x85ebca6b)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
/** Zero marks an unknown date. Games before 1970 have negative times. */
export function formatDate(time: number): string {
  return Number.isFinite(time) && time !== 0 ? dateFormat.format(time) : 'Unknown date'
}

export function formatClock(ms: number): string {
  const safe = Math.max(0, ms)
  const total = safe < 20_000 ? Math.floor(safe / 100) / 10 : Math.ceil(safe / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total - minutes * 60
  if (safe < 20_000) return `${minutes}:${seconds.toFixed(1).padStart(4, '0')}`
  const hours = Math.floor(minutes / 60)
  const tail = `${String(minutes % 60).padStart(hours ? 2 : 1, '0')}:${String(Math.round(seconds)).padStart(2, '0')}`
  return hours ? `${hours}:${tail}` : tail
}

/** Local calendar day, used for streaks and the daily puzzle. */
export function dayKey(time: number = Date.now()): string {
  const date = new Date(time)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString('en')} ${count === 1 ? one : many}`
}

export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`
}

export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  return error instanceof Error && error.message ? error.message : fallback
}
