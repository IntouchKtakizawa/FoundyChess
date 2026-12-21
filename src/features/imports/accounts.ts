/** Usernames the person typed for an import, kept on this device so that the next import starts filled in. */
const KEY = 'foundychess:accounts'

export type Platform = 'lichess' | 'chesscom'
export type SavedAccounts = Partial<Record<Platform, string>>

export function savedAccounts(): SavedAccounts {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (!value || typeof value !== 'object') return {}
    const { lichess, chesscom } = value as Record<string, unknown>
    return { ...(typeof lichess === 'string' && lichess ? { lichess } : {}), ...(typeof chesscom === 'string' && chesscom ? { chesscom } : {}) }
  } catch {
    return {}
  }
}

export function saveAccount(platform: Platform, username: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...savedAccounts(), [platform]: username.trim() }))
  } catch {
    // Without storage the field simply starts empty next time.
  }
}

export function forgetAccount(platform: Platform): void {
  const { [platform]: _removed, ...rest } = savedAccounts()
  try {
    localStorage.setItem(KEY, JSON.stringify(rest))
  } catch {
    // Nothing else to do.
  }
}
