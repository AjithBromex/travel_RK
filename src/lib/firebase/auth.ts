import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  updateProfile,
  deleteUser,
  User,
} from 'firebase/auth'
import { auth } from './config'
import {
  createUserProfile,
  updateUserProfile,
  findUserByUsername,
  checkUserAccountAccess,
} from '@/services/users.service'
import type { UserProfile, UserRole } from '@/types'

let activeAuthTransitions = 0

export function isAuthTransitionInProgress(): boolean {
  return activeAuthTransitions > 0
}

export async function setSessionCookie(): Promise<{ ok: boolean; error?: string }> {
  if (typeof document === 'undefined') return { ok: true }

  try {
    const currentUser = auth.currentUser
    const idToken = currentUser ? await currentUser.getIdToken().catch(() => '') : ''
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: currentUser?.uid || '',
        email: currentUser?.email || '',
        idToken,
      }),
      keepalive: true,
    })

    if (res.status === 403 || res.status === 401) {
      const data = await res.json().catch(() => ({}))
      document.cookie = 'firebase_auth=; path=/; max-age=0; SameSite=Lax'
      return {
        ok: false,
        error: data.error || 'This account has been deleted or disabled by the administrator.',
      }
    }

    if (res.ok) {
      const maxAge = 60 * 60 * 24 * 7
      document.cookie = `firebase_auth=true; path=/; max-age=${maxAge}; SameSite=Lax`
      return { ok: true }
    }
  } catch {
    // Offline/network fallback if server session endpoint is temporarily unreachable
  }

  const maxAge = 60 * 60 * 24 * 7
  document.cookie = `firebase_auth=true; path=/; max-age=${maxAge}; SameSite=Lax`
  return { ok: true }
}

export async function clearSessionCookie() {
  if (typeof document !== 'undefined') {
    document.cookie = 'firebase_auth=; path=/; max-age=0; SameSite=Lax'
    try {
      await fetch('/api/auth/session', { method: 'DELETE', keepalive: true })
    } catch {}
  }
}

/**
 * Normalizes input: if user entered a username instead of email,
 * checks Firestore users collection or constructs user email.
 */
async function resolveLoginEmail(identifier: string): Promise<string> {
  const trimmed = identifier.trim()
  if (trimmed.includes('@')) {
    return trimmed
  }

  const fallback = `${trimmed.toLowerCase()}@gmail.com`

  try {
    // Quick race with 350ms timeout to avoid hanging unauthenticated Firestore permissions
    const lookupPromise = findUserByUsername(trimmed)
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 350))
    const profile = await Promise.race([lookupPromise, timeoutPromise])
    if (profile?.email) {
      return profile.email
    }
  } catch {
    // Fall back to standard username pattern
  }

  return fallback
}

function createDisabledAccountError(message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string }
  err.code = 'auth/user-disabled'
  return err
}

/**
 * Sign in with email or username + password
 */
export async function signInUser(
  identifier: string,
  password: string
): Promise<{ user: User; profile: UserProfile | null }> {
  const email = await resolveLoginEmail(identifier)
  activeAuthTransitions++
  try {
    const credential = await signInWithEmailAndPassword(auth, email, password)

    // 1. Verify user is active and NOT deleted/blocked/revoked in Firestore
    const access = await checkUserAccountAccess(credential.user.uid, credential.user.email || email)
    if (!access.allowed || !access.profile) {
      await firebaseSignOut(auth).catch(() => {})
      await clearSessionCookie()
      throw createDisabledAccountError(
        access.reason || 'This account has been deleted or disabled by the administrator.'
      )
    }

    // 2. Verify server-side session & set auth cookie
    const sessionRes = await setSessionCookie()
    if (!sessionRes.ok) {
      await firebaseSignOut(auth).catch(() => {})
      await clearSessionCookie()
      throw createDisabledAccountError(
        sessionRes.error || 'This account has been deleted or disabled by the administrator.'
      )
    }

    const profile = access.profile
    const loginUsername = (
      identifier.trim().replace(/@gmail\.com$/i, '').replace(/@.*$/, '') ||
      credential.user.email?.split('@')[0] ||
      identifier
    ).toUpperCase()

    const updates: Partial<UserProfile> = {}
    if (profile.displayName !== loginUsername && loginUsername) {
      profile.displayName = loginUsername
      profile.userId = loginUsername
      updates.displayName = loginUsername
      updates.userId = loginUsername
    }
    if (!profile.email) {
      const resolvedEmail = credential.user.email || email || `${loginUsername.toLowerCase()}@gmail.com`
      profile.email = resolvedEmail
      updates.email = resolvedEmail
    }
    if (Object.keys(updates).length > 0) {
      updateUserProfile(credential.user.uid, updates).catch(() => {})
    }

    return { user: credential.user, profile }
  } finally {
    activeAuthTransitions = Math.max(0, activeAuthTransitions - 1)
  }
}

/**
 * Sign up a new user with email, password, and role
 */
export async function signUpUser(
  email: string,
  password: string,
  displayName: string,
  role: UserRole = 'staff',
  username?: string
): Promise<{ user: User; profile: UserProfile }> {
  activeAuthTransitions++
  try {
    const normalizedEmail = email.trim().toLowerCase()
    const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password)

    // Prevent deleted/revoked emails from re-registering unless restored/re-added by admin
    const accessCheck = await checkUserAccountAccess(credential.user.uid, normalizedEmail)
    if (!accessCheck.allowed && accessCheck.reason?.includes('deleted or disabled')) {
      await deleteUser(credential.user).catch(() => {})
      await firebaseSignOut(auth).catch(() => {})
      await clearSessionCookie()
      throw createDisabledAccountError(accessCheck.reason)
    }

    if (displayName) {
      await updateProfile(credential.user, { displayName })
    }

    const cleanUserId = (username || displayName || normalizedEmail.split('@')[0]).toUpperCase()

    const profile = await createUserProfile(credential.user.uid, {
      email: credential.user.email || normalizedEmail,
      displayName,
      role: role || 'staff',
      userId: cleanUserId,
    })

    const sessionRes = await setSessionCookie()
    if (!sessionRes.ok) {
      await firebaseSignOut(auth).catch(() => {})
      await clearSessionCookie()
      throw createDisabledAccountError(
        sessionRes.error || 'This account has been deleted or disabled by the administrator.'
      )
    }

    return { user: credential.user, profile }
  } finally {
    activeAuthTransitions = Math.max(0, activeAuthTransitions - 1)
  }
}

/**
 * Sign out current user and clear cookie
 */
export async function signOutUser(): Promise<void> {
  try {
    await firebaseSignOut(auth)
  } finally {
    await clearSessionCookie()
  }
}

/**
 * Send password reset email
 */
export async function sendPasswordReset(identifier: string): Promise<void> {
  const email = await resolveLoginEmail(identifier)
  await sendPasswordResetEmail(auth, email)
}

/**
 * Human-friendly error translation for Firebase Auth codes
 */
export function getFriendlyAuthErrorMessage(error: unknown): string {
  const err = error as { code?: string; message?: string }
  const code = err?.code || ''
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid User ID/Email or password. Please check your credentials.'
    case 'auth/invalid-email':
      return 'Please enter a valid email address.'
    case 'auth/user-disabled':
      return err?.message || 'This account has been deleted or disabled. Please contact the administrator.'
    case 'auth/too-many-requests':
      return 'Too many unsuccessful attempts. Access has been temporarily locked for security. Please try again later.'
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists.'
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.'
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is currently disabled in your Firebase project. Please enable it in Firebase Console → Authentication → Sign-in method.'
    case 'auth/api-key-not-valid':
    case 'auth/invalid-api-key':
      return 'Firebase API Key is invalid or expired. Please check your project settings.'
    case 'auth/network-request-failed':
      return 'Network connection error. Please check your internet connectivity.'
    default:
      return err?.message || 'Authentication failed. Please try again.'
  }
}
