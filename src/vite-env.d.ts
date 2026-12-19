/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly APP_VERSION?: string
  readonly VITE_FIREBASE_API_KEY?: string
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string
  readonly VITE_FIREBASE_PROJECT_ID?: string
  readonly VITE_FIREBASE_APP_ID?: string
  readonly VITE_COACH_ENDPOINT?: string
}
