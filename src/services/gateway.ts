import type { RemoteStore } from './sync'

export interface AccountUser {
  uid: string
  name: string | null
  email: string | null
  photo: string | null
}

/** Everything the app needs from an identity provider plus cloud database. */
export interface AccountGateway {
  onUser(listener: (user: AccountUser | null) => void): () => void
  signIn(): Promise<void>
  signOut(): Promise<void>
  remote(uid: string): RemoteStore
}

const env = import.meta.env

export const firebaseConfig =
  env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_AUTH_DOMAIN && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID
    ? {
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      }
    : null

/** Null when the build has no Firebase project. The SDK is only downloaded when it is needed. */
export const loadGateway: (() => Promise<AccountGateway>) | null = firebaseConfig
  ? async () => (await import('./firebase')).createFirebaseGateway(firebaseConfig)
  : null
