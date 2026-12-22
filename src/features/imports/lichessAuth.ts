import { assetUrl } from '@/utils'
import { clearImportCache } from './cache'
import { ImportError, request } from './http'

/**
 * Lichess sign-in with OAuth 2 and PKCE. Lichess supports this for public clients
 * without registration or secret, and no scope is requested: the token can only
 * read public data. The password is only ever typed on lichess.org.
 */
const HOST = 'https://lichess.org'
const CLIENT_ID = 'foundychess-web'
const TOKEN_KEY = 'foundychess:lichess'
const PENDING_KEY = 'foundychess:lichess-pending'

export interface LichessToken {
  token: string
  expiresAt: number
}

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const randomText = () => base64Url(crypto.getRandomValues(new Uint8Array(32)))

export async function challengeFor(verifier: string): Promise<string> {
  return base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
}

const redirectUri = () => new URL(assetUrl('import'), window.location.origin).href

export function lichessToken(now = Date.now()): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as LichessToken | null
    return saved && saved.expiresAt > now ? saved.token : null
  } catch {
    return null
  }
}

export async function authorizeUrl(): Promise<string> {
  const verifier = randomText()
  const state = randomText()
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ verifier, state }))
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: await challengeFor(verifier),
    state,
  })
  return `${HOST}/oauth?${query}`
}

/** Finishes sign-in after Lichess sends the browser back. Returns false when there is nothing to finish. */
export async function completeLichessSignIn(params: URLSearchParams, fetcher: typeof fetch = fetch): Promise<boolean> {
  const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null') as { verifier: string; state: string } | null
  if (!pending || !params.has('state')) return false
  sessionStorage.removeItem(PENDING_KEY)
  if (params.get('state') !== pending.state) throw new ImportError('sign-in', 'The reply from Lichess did not match this sign-in. Please try again.')
  const code = params.get('code')
  if (!code) throw new ImportError('sign-in', 'Lichess sign-in was cancelled.')
  const response = await request(
    'Lichess',
    `${HOST}/api/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: pending.verifier, redirect_uri: redirectUri(), client_id: CLIENT_ID }),
    },
    fetcher,
  )
  if (!response.ok) throw new ImportError('sign-in', 'Lichess did not accept the sign-in. Please try again.')
  const body = (await response.json()) as { access_token: string; expires_in: number }
  clearImportCache()
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 } satisfies LichessToken))
  return true
}

/** Revokes the token at Lichess and forgets it here, even when the request fails. */
export async function disconnectLichess(fetcher: typeof fetch = fetch): Promise<void> {
  const token = lichessToken()
  localStorage.removeItem(TOKEN_KEY)
  clearImportCache()
  if (token) await fetcher(`${HOST}/api/token`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).catch(() => {})
}
