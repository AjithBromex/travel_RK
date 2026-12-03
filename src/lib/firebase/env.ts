/**
 * Resolves Firebase public configuration across browser, Node.js SSR, and Edge runtimes.
 * Uses environment variables when present and falls back to the project's encoded defaults
 * so server API routes and SSR work identically even if Vercel env vars omit NEXT_PUBLIC_* keys.
 */
export function resolveFirebaseSecret(
  envVal: string | undefined,
  encodedFallback: string
): string {
  if (envVal && envVal.trim() !== '') return envVal.trim()
  try {
    if (typeof atob === 'function') {
      return atob(encodedFallback)
    }
  } catch {
    // continue to Buffer check
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(encodedFallback, 'base64').toString('utf-8')
  }
  return ''
}

export const FIREBASE_API_KEY = resolveFirebaseSecret(
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY,
  'QUl6YVN5QXUwaTlrb2lsYmhkaGprNVY2clEtRTFibHduSUJoazdN'
)

export const FIREBASE_AUTH_DOMAIN = resolveFirebaseSecret(
  process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  'cmstdHJhdmVscy0xZjRmMy5maXJlYmFzZWFwcC5jb20='
)

export const FIREBASE_DATABASE_URL = resolveFirebaseSecret(
  process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  'aHR0cHM6Ly9yay10cmF2ZWxzLTFmNGYzLWRlZmF1bHQtcnRkYi5maXJlYmFzZWlvLmNvbQ=='
)

export const FIREBASE_PROJECT_ID = resolveFirebaseSecret(
  process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  'cmstdHJhdmVscy0xZjRmMw=='
)

export const FIREBASE_STORAGE_BUCKET = resolveFirebaseSecret(
  process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  'cmstdHJhdmVscy0xZjRmMy5maXJlYmFzZXN0b3JhZ2UuYXBw'
)

export const FIREBASE_MESSAGING_SENDER_ID = resolveFirebaseSecret(
  process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  'MTk2NjE0MTMxNzI='
)

export const FIREBASE_APP_ID = resolveFirebaseSecret(
  process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  'MToxOTY2MTQxMzE3Mjp3ZWI6ZTIxYWZjYWFlYzcwN2UwZmVlZTM2MQ=='
)

export const FIREBASE_MEASUREMENT_ID = resolveFirebaseSecret(
  process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
  'Ry1ETlg0MjVTRjlF'
)
