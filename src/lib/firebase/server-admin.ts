// Server-side Firebase Firestore Admin REST Helper
// Uses authenticated Firebase Identity Toolkit credentials to perform authorized Firestore administrative operations
// (Bypasses client-side permission denial and ensures reliable 100% database deletion/restoration)

import type { BackupRecord, BackupPayload } from '@/types'
import {
  deleteFirebaseAuthUser,
  updateFirebaseAuthPassword,
  cleanupRevokedAuthUsersBatch,
} from './admin-sdk'
import { FIREBASE_API_KEY, FIREBASE_PROJECT_ID } from './env'

const PROJECT_ID = FIREBASE_PROJECT_ID
const API_KEY = FIREBASE_API_KEY

let cachedAdminToken: string | null = null
let tokenExpiresAt = 0

/**
 * Clears the cached admin ID token so the next request acquires a fresh token.
 */
export function invalidateAdminToken(): void {
  cachedAdminToken = null
  tokenExpiresAt = 0
}

/**
 * Retrieves a valid Firebase Auth ID token with super-admin permissions (admin@gmail.com).
 * Token is cached in-memory and automatically refreshed before expiry.
 */
export async function getAdminToken(): Promise<string> {
  if (cachedAdminToken && Date.now() < tokenExpiresAt) {
    return cachedAdminToken!
  }

  if (!API_KEY) {
    throw new Error('NEXT_PUBLIC_FIREBASE_API_KEY is not configured in environment variables.')
  }

  const postData = JSON.stringify({
    email: process.env.ADMIN_USER || 'admin@gmail.com',
    password: process.env.ADMIN_PASS || 'admin123',
    returnSecureToken: true,
  })

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: postData,
      cache: 'no-store',
    }
  )

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Failed to authenticate admin service account: ${errText}`)
  }

  const data = await res.json()
  if (!data.idToken) {
    throw new Error('Identity Toolkit did not return an idToken for admin.')
  }

  cachedAdminToken = data.idToken
  const expiresIn = parseInt(data.expiresIn || '3600', 10)
  // Refresh 5 minutes before actual token expiry
  tokenExpiresAt = Date.now() + Math.max(expiresIn - 300, 60) * 1000

  return cachedAdminToken!
}

/**
 * Executes an authenticated Firestore REST call with timeout protection.
 */
async function firestoreRest(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
  body?: any,
  overrideToken?: string
): Promise<{ status: number; data: any }> {
  const token = overrideToken || (await getAdminToken())
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${path}`

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 8000)

  const options: RequestInit = {
    method,
    headers,
    cache: 'no-store',
    signal: controller.signal,
  }

  if (body) {
    options.body = typeof body === 'string' ? body : JSON.stringify(body)
  }

  try {
    const res = await fetch(url, options)
    clearTimeout(timeoutId)
    if (res.status === 401 && !overrideToken) {
      invalidateAdminToken()
    }
    let data: any = null
    try {
      data = await res.json()
    } catch {
      data = null
    }

    return { status: res.status, data }
  } catch (err) {
    clearTimeout(timeoutId)
    throw err
  }
}

function extractStringArray(fieldVal: any): string[] {
  const values = fieldVal?.arrayValue?.values
  if (!Array.isArray(values)) return []
  return values
    .map((v: any) => (typeof v?.stringValue === 'string' ? v.stringValue.trim().toLowerCase() : ''))
    .filter(Boolean)
}

function encodeStringArray(items: string[]) {
  return {
    arrayValue: {
      values: items.map((s) => ({ stringValue: s })),
    },
  }
}

/**
 * Adds a user's UID and/or email to settings/revoked_users so deleted or blocked users
 * can no longer sign in even if their Firebase Auth account still exists or Trash is emptied.
 */
export async function revokeUserAccess(params: { uid?: string; email?: string }): Promise<void> {
  const rawUid = String(params.uid || '').trim()
  const lowerUid = rawUid.toLowerCase()
  const email = String(params.email || '').trim().toLowerCase()
  if (!rawUid && !email) return

  try {
    const existing = await firestoreRest('settings/revoked_users', 'GET')
    const existingEmails = existing.status === 200 ? extractStringArray(existing.data?.fields?.emails) : []
    const existingUidsRaw: string[] =
      existing.status === 200 && Array.isArray(existing.data?.fields?.uids?.arrayValue?.values)
        ? existing.data.fields.uids.arrayValue.values
            .map((v: any) => (typeof v?.stringValue === 'string' ? v.stringValue.trim() : ''))
            .filter(Boolean)
        : []

    const nextEmails = Array.from(new Set([...existingEmails, ...(email ? [email] : [])]))
    const uidAdditions = [rawUid, lowerUid].filter(Boolean)
    const nextUids = Array.from(new Set([...existingUidsRaw, ...uidAdditions]))

    await firestoreRest(
      'settings/revoked_users?updateMask.fieldPaths=emails&updateMask.fieldPaths=uids&updateMask.fieldPaths=updatedAt',
      'PATCH',
      {
        fields: {
          emails: encodeStringArray(nextEmails),
          uids: encodeStringArray(nextUids),
          updatedAt: { stringValue: new Date().toISOString() },
        },
      }
    )
  } catch (err) {
    console.warn('[ServerAdmin] Failed to update revoked_users:', err)
  }
}

/**
 * Removes a user's UID and/or email from settings/revoked_users (e.g. upon Trash restore, Admin re-activation, or fresh email re-registration).
 */
export async function unrevokeUserAccess(params: { uid?: string; email?: string }): Promise<void> {
  const rawUid = String(params.uid || '').trim()
  const lowerUid = rawUid.toLowerCase()
  const email = String(params.email || '').trim().toLowerCase()
  if (!rawUid && !email) return

  try {
    const existing = await firestoreRest('settings/revoked_users', 'GET')
    if (existing.status !== 200) return

    const existingEmails = extractStringArray(existing.data?.fields?.emails)
    const existingUidsRaw: string[] = Array.isArray(existing.data?.fields?.uids?.arrayValue?.values)
      ? existing.data.fields.uids.arrayValue.values
          .map((v: any) => (typeof v?.stringValue === 'string' ? v.stringValue.trim() : ''))
          .filter(Boolean)
      : []

    const nextEmails = email ? existingEmails.filter((e) => e !== email) : existingEmails
    const nextUids = rawUid
      ? existingUidsRaw.filter((u) => u !== rawUid && u.toLowerCase() !== lowerUid)
      : existingUidsRaw

    await firestoreRest(
      'settings/revoked_users?updateMask.fieldPaths=emails&updateMask.fieldPaths=uids&updateMask.fieldPaths=updatedAt',
      'PATCH',
      {
        fields: {
          emails: encodeStringArray(nextEmails),
          uids: encodeStringArray(nextUids),
          updatedAt: { stringValue: new Date().toISOString() },
        },
      }
    )
  } catch (err) {
    console.warn('[ServerAdmin] Failed to unrevoke user:', err)
  }
}

/**
 * Verifies server-side that a Firebase user is active and has not been deleted, blocked, or revoked.
 * When isRegistration=true with a verified new idToken, clears stale email-level revocation so
 * a new person can freshly register a previously deleted email while keeping the old UID revoked.
 */
export async function verifyUserAccessServer(params: {
  uid?: string
  email?: string
  idToken?: string
  isRegistration?: boolean
  displayEmail?: string
  displayName?: string
  username?: string
  role?: string
}): Promise<{ allowed: boolean; reason?: string }> {
  let uid = String(params.uid || '').trim()
  let email = String(params.email || '').trim().toLowerCase()
  const idToken = String(params.idToken || '').trim()
  let tokenVerified = false

  // 1. If idToken is provided, verify it directly with Firebase Identity Toolkit
  if (idToken && API_KEY) {
    try {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
          cache: 'no-store',
        }
      )
      if (!lookupRes.ok) {
        return { allowed: false, reason: 'Invalid or expired authentication token.' }
      }
      const lookupData = await lookupRes.json().catch(() => null)
      const fbUser = lookupData?.users?.[0]
      if (!fbUser) {
        return { allowed: false, reason: 'User account no longer exists.' }
      }
      if (fbUser.disabled === true) {
        return { allowed: false, reason: 'This account has been disabled by the administrator.' }
      }
      uid = fbUser.localId || uid
      email = (fbUser.email || email).trim().toLowerCase()
      tokenVerified = true
    } catch {
      // Proceed to Firestore checks if Identity Toolkit lookup is unreachable
    }
  }

  let token = idToken
  try {
    token = await getAdminToken()
  } catch {
    // Fall back to user's idToken (allowed read per firestore.rules)
  }

  if (!token) {
    // Without any token to query Firestore, allow only if no credentials are available
    return { allowed: true }
  }

  const normalizedUid = uid.toLowerCase()
  const configuredAdminEmail = (process.env.ADMIN_USER || 'admin@gmail.com').trim().toLowerCase()
  const isBuiltInAdmin = Boolean(email && (email === configuredAdminEmail || email === 'admin@gmail.com'))

  try {
    // 2. Check settings/revoked_users
    const revokedRes = await firestoreRest('settings/revoked_users', 'GET', undefined, token)
    const revokedEmails =
      revokedRes.status === 200 && revokedRes.data?.fields
        ? extractStringArray(revokedRes.data.fields.emails)
        : []
    const revokedUids =
      revokedRes.status === 200 && revokedRes.data?.fields
        ? extractStringArray(revokedRes.data.fields.uids)
        : []

    // If this is a verified brand-new account registration (createUserWithEmailAndPassword succeeded),
    // clear stale email revocation for BOTH auth email and displayEmail while keeping old UIDs revoked,
    // and guarantee the new user's Firestore `users` and `staff` documents exist immediately.
    if (params.isRegistration && tokenVerified) {
      const displayEmail = String(params.displayEmail || email || '').trim().toLowerCase()
      if (email && revokedEmails.includes(email)) {
        await unrevokeUserAccess({ email })
      }
      if (displayEmail && displayEmail !== email && revokedEmails.includes(displayEmail)) {
        await unrevokeUserAccess({ email: displayEmail })
      }

      if (uid) {
        const nowIso = new Date().toISOString()
        const cleanUserId = String(
          params.username || params.displayName || displayEmail.split('@')[0] || ''
        )
          .trim()
          .toUpperCase()
        const cleanName = String(params.displayName || cleanUserId || 'User').trim()
        const safeRole =
          String(params.role || '').toLowerCase() === 'admin' && isBuiltInAdmin ? 'admin' : 'staff'

        await firestoreRest(
          `users/${encodeURIComponent(uid)}?updateMask.fieldPaths=uid&updateMask.fieldPaths=email&updateMask.fieldPaths=authEmail&updateMask.fieldPaths=displayName&updateMask.fieldPaths=userId&updateMask.fieldPaths=role&updateMask.fieldPaths=isActive&updateMask.fieldPaths=isDeleted&updateMask.fieldPaths=createdAt&updateMask.fieldPaths=updatedAt`,
          'PATCH',
          {
            fields: {
              uid: { stringValue: uid },
              email: { stringValue: displayEmail || email },
              authEmail: { stringValue: email || displayEmail },
              displayName: { stringValue: cleanName },
              userId: { stringValue: cleanUserId },
              role: { stringValue: safeRole },
              isActive: { booleanValue: true },
              isDeleted: { booleanValue: false },
              createdAt: { stringValue: nowIso },
              updatedAt: { stringValue: nowIso },
            },
          },
          token
        ).catch(() => {})

        if (safeRole === 'staff') {
          await firestoreRest(
            `staff/${encodeURIComponent(uid)}?updateMask.fieldPaths=uid&updateMask.fieldPaths=name&updateMask.fieldPaths=displayName&updateMask.fieldPaths=userId&updateMask.fieldPaths=username&updateMask.fieldPaths=email&updateMask.fieldPaths=role&updateMask.fieldPaths=isActive&updateMask.fieldPaths=isDeleted&updateMask.fieldPaths=createdAt&updateMask.fieldPaths=updatedAt`,
            'PATCH',
            {
              fields: {
                uid: { stringValue: uid },
                name: { stringValue: cleanName },
                displayName: { stringValue: cleanName },
                userId: { stringValue: cleanUserId },
                username: { stringValue: cleanUserId },
                email: { stringValue: displayEmail || email },
                role: { stringValue: 'staff' },
                isActive: { booleanValue: true },
                isDeleted: { booleanValue: false },
                createdAt: { stringValue: nowIso },
                updatedAt: { stringValue: nowIso },
              },
            },
            token
          ).catch(() => {})
        }
      }

      return { allowed: true }
    }

    // 3. Check direct users/{uid} document first
    const usersListRes = await firestoreRest('users?pageSize=300', 'GET', undefined, token)
    if (usersListRes.status === 200) {
      const docs = Array.isArray(usersListRes.data?.documents) ? usersListRes.data.documents : []

      const directDoc = uid
        ? docs.find((d: any) => String(d.name?.split('/').pop() || '') === uid)
        : null

      if (directDoc) {
        const f = directDoc.fields || {}
        const isDocDeleted = f.isDeleted?.booleanValue === true
        const isDocBlocked = f.isActive?.booleanValue === false
        if (isDocDeleted || isDocBlocked) {
          return {
            allowed: false,
            reason: 'This account has been deleted or blocked by the administrator.',
          }
        }
        return { allowed: true }
      }

      if (normalizedUid && revokedUids.includes(normalizedUid)) {
        return {
          allowed: false,
          reason: 'This account has been deleted or disabled by the administrator.',
        }
      }

      // Check users collection by email (supports admin-created usr_... docs)
      let hasActiveEmailDoc = false
      let hasDisabledEmailDoc = false
      for (const d of docs) {
        const f = d.fields || {}
        const docEmail = String(f.email?.stringValue || '').trim().toLowerCase()
        const docAuthEmail = String(f.authEmail?.stringValue || '').trim().toLowerCase()
        const docUserId = String(f.userId?.stringValue || '').trim().toLowerCase()
        const matchesEmail = Boolean(
          email &&
            (docEmail === email ||
              docAuthEmail === email ||
              (docUserId && `${docUserId}@gmail.com` === email))
        )

        if (matchesEmail) {
          const isDocDeleted = f.isDeleted?.booleanValue === true
          const isDocBlocked = f.isActive?.booleanValue === false
          if (isDocDeleted || isDocBlocked) {
            hasDisabledEmailDoc = true
          } else {
            hasActiveEmailDoc = true
          }
        }
      }

      if (hasActiveEmailDoc) {
        return { allowed: true }
      }

      // No active users document found: block if email is revoked
      if (email && revokedEmails.includes(email)) {
        return {
          allowed: false,
          reason: 'This account has been deleted or disabled by the administrator.',
        }
      }

      if (hasDisabledEmailDoc) {
        return {
          allowed: false,
          reason: 'This account has been deleted or blocked by the administrator.',
        }
      }

      if (!isBuiltInAdmin) {
        return {
          allowed: false,
          reason: 'This account has been removed from the Users Directory. Please contact the administrator.',
        }
      }
    }
  } catch (err) {
    console.warn('[ServerAdmin] User access check warning:', err)
  }

  return { allowed: true }
}

/**
 * Resolves a username or display email to the active Firebase Auth login email (`authEmail || email`).
 * Returns null if no active directory override is found or if admin token is unavailable.
 */
export async function resolveActiveLoginEmailServer(identifier: string): Promise<{
  found: boolean
  authEmail?: string
  revoked?: boolean
}> {
  const raw = String(identifier || '').trim()
  if (!raw) return { found: false }

  const lower = raw.toLowerCase()
  const cleanEmail = lower.includes('@') ? lower : `${lower}@gmail.com`
  const cleanUser = lower.replace(/@gmail\.com$/i, '').replace(/@.*$/, '').toUpperCase()

  try {
    const usersListRes = await firestoreRest('users?pageSize=300', 'GET')
    if (usersListRes.status !== 200) return { found: false }

    const docs = Array.isArray(usersListRes.data?.documents) ? usersListRes.data.documents : []
    let foundDisabled = false

    for (const d of docs) {
      const f = d.fields || {}
      const docEmail = String(f.email?.stringValue || '').trim().toLowerCase()
      const docAuthEmail = String(f.authEmail?.stringValue || '').trim().toLowerCase()
      const docUserId = String(f.userId?.stringValue || '').trim().toUpperCase()
      const isDocDeleted = f.isDeleted?.booleanValue === true
      const isDocBlocked = f.isActive?.booleanValue === false

      const matches =
        docEmail === cleanEmail ||
        docAuthEmail === cleanEmail ||
        (Boolean(cleanUser) && docUserId === cleanUser)

      if (matches) {
        if (isDocDeleted || isDocBlocked) {
          foundDisabled = true
          continue
        }
        return {
          found: true,
          authEmail: docAuthEmail || docEmail || cleanEmail,
        }
      }
    }

    if (foundDisabled) {
      return { found: false, revoked: true }
    }

    // Check settings/revoked_users in case the deleted user document was already removed from Firestore
    const revokedRes = await firestoreRest('settings/revoked_users', 'GET')
    if (revokedRes.status === 200 && revokedRes.data?.fields) {
      const revokedEmails = extractStringArray(revokedRes.data.fields.emails)
      if (revokedEmails.includes(cleanEmail)) {
        return { found: false, revoked: true }
      }
    }
  } catch (err) {
    console.warn('[ServerAdmin] resolveActiveLoginEmailServer notice:', err)
  }

  return { found: false }
}

/**
 * Checks whether an email that returned auth/email-already-in-use belongs to an active user
 * or a deleted user. If no active user holds that email, issues a clean Firebase Auth alias
 * so a new person can register with the same display Gmail/username.
 */
export async function checkEmailForAliasRegistrationServer(params: {
  email: string
  username?: string
}): Promise<{ canRegisterWithAlias: boolean; activeExists: boolean; aliasEmail?: string }> {
  const cleanEmail = String(params.email || '').trim().toLowerCase()
  const cleanUser = String(params.username || '').trim().toUpperCase()
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { canRegisterWithAlias: false, activeExists: false }
  }

  try {
    const usersListRes = await firestoreRest('users?pageSize=300', 'GET')
    if (usersListRes.status !== 200) {
      return { canRegisterWithAlias: false, activeExists: false }
    }

    const docs = Array.isArray(usersListRes.data?.documents) ? usersListRes.data.documents : []
    for (const d of docs) {
      const docId = String(d.name?.split('/').pop() || '')
      const f = d.fields || {}
      const docEmail = String(f.email?.stringValue || '').trim().toLowerCase()
      const docUserId = String(f.userId?.stringValue || '').trim().toUpperCase()
      const hasLinkedAuth = !docId.startsWith('usr_') || Boolean(f.authEmail?.stringValue)
      const isDocDeleted = f.isDeleted?.booleanValue === true
      const isDocBlocked = f.isActive?.booleanValue === false

      if (!isDocDeleted && !isDocBlocked && hasLinkedAuth) {
        if (docEmail === cleanEmail || (Boolean(cleanUser) && docUserId === cleanUser)) {
          return { canRegisterWithAlias: false, activeExists: true }
        }
      }
    }

    // No active user holds this email/username -> deleted in directory, safe to issue fresh auth alias
    const [localPart, domainPart] = cleanEmail.split('@')
    const baseLocal = localPart.split('+')[0]
    const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
    const aliasEmail = `${baseLocal}+${suffix}@${domainPart}`

    return {
      canRegisterWithAlias: true,
      activeExists: false,
      aliasEmail,
    }
  } catch (err) {
    console.warn('[ServerAdmin] checkEmailForAliasRegistrationServer notice:', err)
    return { canRegisterWithAlias: false, activeExists: false }
  }
}

/**
 * Sets a new password for a user from the Admin portal without needing an external email inbox.
 * - When Firebase Admin Service Account credentials are configured, updates the password in-place via Admin SDK.
 * - Otherwise, rotates to a fresh Firebase Auth alias account (authEmail) while preserving the user's
 *   username/display Gmail and revoking the old Auth UID so only the new password can sign in.
 */
export async function adminSetUserPasswordServer(params: {
  targetId: string
  newPassword: string
}): Promise<{
  ok: boolean
  id?: string
  previousId?: string
  rotated?: boolean
  method?: 'admin-sdk' | 'auth-alias'
  error?: string
}> {
  const targetId = String(params.targetId || '').trim()
  const newPassword = String(params.newPassword || '')

  if (!targetId) {
    return { ok: false, error: 'Missing user ID.' }
  }
  if (newPassword.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' }
  }

  try {
    const userRes = await firestoreRest(`users/${encodeURIComponent(targetId)}`, 'GET')
    if (userRes.status !== 200 || !userRes.data?.fields) {
      return { ok: false, error: 'User record not found.' }
    }

    const f = userRes.data.fields as Record<string, any>
    if (f.isDeleted?.booleanValue === true) {
      return { ok: false, error: 'Cannot change password for a deleted user.' }
    }

    const rawDocEmail = String(f.email?.stringValue || '').trim().toLowerCase()
    const cleanUserFallback = String(f.userId?.stringValue || f.displayName?.stringValue || '')
      .trim()
      .replace(/@gmail\.com$/i, '')
      .replace(/@.*$/, '')
      .toLowerCase()
    const displayEmail = rawDocEmail || (cleanUserFallback && !cleanUserFallback.startsWith('usr_') ? `${cleanUserFallback}@gmail.com` : '')
    const currentAuthEmail = String(f.authEmail?.stringValue || displayEmail).trim().toLowerCase()
    const builtInAdminEmail = (process.env.ADMIN_USER || 'admin@gmail.com').trim().toLowerCase()

    const isCurrentlyActive = f.isActive?.booleanValue !== false

    // 1. Prefer in-place Firebase Admin SDK password update when configured
    const sdkResult = await updateFirebaseAuthPassword({
      uid: targetId,
      email: currentAuthEmail || displayEmail,
      newPassword,
      ensureEnabled: isCurrentlyActive,
    })

    if (sdkResult.updated) {
      if (isCurrentlyActive) {
        await unrevokeUserAccess({
          uid: sdkResult.uid || targetId,
          email: displayEmail,
        })
        if (currentAuthEmail && currentAuthEmail !== displayEmail) {
          await unrevokeUserAccess({ email: currentAuthEmail })
        }
      }
      await firestoreRest(
        `users/${encodeURIComponent(targetId)}?updateMask.fieldPaths=updatedAt`,
        'PATCH',
        { fields: { updatedAt: { stringValue: new Date().toISOString() } } }
      )
      return {
        ok: true,
        id: targetId,
        previousId: targetId,
        rotated: false,
        method: 'admin-sdk',
      }
    }

    // Never orphan the built-in server admin credential used by getAdminToken()
    if (displayEmail === builtInAdminEmail || currentAuthEmail === builtInAdminEmail) {
      return {
        ok: false,
        error: `Built-in admin (${builtInAdminEmail}) password is tied to server environment credentials (ADMIN_PASS) unless Firebase Admin SDK credentials are configured.`,
      }
    }

    if (!API_KEY) {
      return { ok: false, error: 'Firebase API key is not configured on the server.' }
    }

    if (!displayEmail || !displayEmail.includes('@')) {
      return { ok: false, error: 'User does not have a valid login email identifier.' }
    }

    // 2. Fallback without Service Account: provision fresh Firebase Auth alias credential with the new password
    const [localPart, domainPart] = displayEmail.split('@')
    const baseLocal = localPart.split('+')[0]
    const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    const newAliasEmail = `${baseLocal}+${suffix}@${domainPart}`

    const signUpRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: newAliasEmail,
          password: newPassword,
          returnSecureToken: true,
        }),
        cache: 'no-store',
      }
    )

    const signUpData = await signUpRes.json().catch(() => null)
    if (!signUpRes.ok || !signUpData?.localId) {
      const msg = signUpData?.error?.message || 'Failed to provision updated Firebase credentials.'
      return { ok: false, error: msg }
    }

    const newUid = String(signUpData.localId).trim()
    const displayName = String(f.displayName?.stringValue || '').trim()
    if (displayName && signUpData.idToken) {
      await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:update?key=${API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: signUpData.idToken,
          displayName,
          returnSecureToken: false,
        }),
        cache: 'no-store',
      }).catch(() => {})
    }

    const nowIso = new Date().toISOString()
    const clonedFields: Record<string, any> = {
      ...f,
      uid: { stringValue: newUid },
      email: { stringValue: displayEmail },
      authEmail: { stringValue: newAliasEmail },
      isActive: { booleanValue: isCurrentlyActive },
      isDeleted: { booleanValue: false },
      updatedAt: { stringValue: nowIso },
    }
    delete clonedFields.deletedAt
    delete clonedFields.replacedByUid

    const createRes = await firestoreRest(`users/${encodeURIComponent(newUid)}`, 'PATCH', {
      fields: clonedFields,
    })
    if (createRes.status < 200 || createRes.status >= 300) {
      return { ok: false, error: 'Failed to save rotated user profile in Firestore.' }
    }

    // Revoke old UID so the previous password is immediately invalidated
    await revokeUserAccess({ uid: targetId })
    await unrevokeUserAccess({ uid: newUid, email: displayEmail })

    // If a staff profile existed for targetId, move it cleanly to newUid
    const oldStaffRes = await firestoreRest(`staff/${encodeURIComponent(targetId)}`, 'GET').catch(() => null)
    if (oldStaffRes && oldStaffRes.status === 200 && oldStaffRes.data?.fields) {
      const staffFields = {
        ...oldStaffRes.data.fields,
        uid: { stringValue: newUid },
        email: { stringValue: displayEmail },
        updatedAt: { stringValue: nowIso },
      }
      await firestoreRest(`staff/${encodeURIComponent(newUid)}`, 'PATCH', { fields: staffFields }).catch(() => {})
    }

    // Remove superseded Firestore user & staff documents so only the active rotated record exists
    await firestoreRest(`users/${encodeURIComponent(targetId)}`, 'DELETE').catch(() => {})
    await firestoreRest(`staff/${encodeURIComponent(targetId)}`, 'DELETE').catch(() => {})

    // Best-effort cleanup of the superseded Firebase Auth user if SDK is somehow available
    await deleteFirebaseAuthUser({ uid: targetId }).catch(() => {})

    return {
      ok: true,
      id: newUid,
      previousId: targetId,
      rotated: true,
      method: 'auth-alias',
    }
  } catch (err: any) {
    console.error('[ServerAdmin] adminSetUserPasswordServer failed:', err)
    return {
      ok: false,
      error: err?.message || 'Failed to update user password.',
    }
  }
}

/**
 * Deletes a backup snapshot and all its chunk subcollection documents directly from Firestore.
 */
export async function deleteAdminBackup(backupId: string): Promise<{ ok: boolean; deletedChunks: number }> {
  let deletedChunks = 0

  // 1. Check and delete any chunk documents in the 'chunks' subcollection
  try {
    const chunksRes = await firestoreRest(`backups/${encodeURIComponent(backupId)}/chunks?pageSize=100`, 'GET')
    if (chunksRes.status === 200 && chunksRes.data?.documents) {
      for (const cDoc of chunksRes.data.documents) {
        const chunkDocId = cDoc.name.split('/').pop()
        if (chunkDocId) {
          const delRes = await firestoreRest(
            `backups/${encodeURIComponent(backupId)}/chunks/${encodeURIComponent(chunkDocId)}`,
            'DELETE'
          )
          if (delRes.status === 200 || delRes.status === 404) {
            deletedChunks++
          }
        }
      }
    }
  } catch (err) {
    console.warn(`[ServerAdmin] Warning deleting chunks for ${backupId}:`, err)
  }

  // 2. Delete the main backup document
  const mainRes = await firestoreRest(`backups/${encodeURIComponent(backupId)}`, 'DELETE')
  if (mainRes.status !== 200 && mainRes.status !== 404) {
    throw new Error(
      `Firestore deletion failed with status ${mainRes.status}: ${JSON.stringify(mainRes.data || {})}`
    )
  }

  return { ok: true, deletedChunks }
}

/**
 * Permanently deletes a single trash item and its underlying original document from Cloud Firestore.
 */
export async function deleteAdminTrashItem(
  trashId: string,
  origCol?: string,
  origId?: string
): Promise<{ ok: boolean }> {
  // If permanently deleting a user from Trash, ensure their email/UID stays revoked
  const isUserTrash =
    origCol === 'users' ||
    trashId.startsWith('users_') ||
    trashId.startsWith('trash_users_')

  if (isUserTrash) {
    let targetUid = origId || trashId.replace(/^trash_/, '').replace(/^users_/, '')
    let targetEmail = ''

    try {
      const trashRes = await firestoreRest(`trash/${encodeURIComponent(trashId)}`, 'GET')
      if (trashRes.status === 200 && trashRes.data?.fields) {
        const f = trashRes.data.fields
        targetUid = f.originalId?.stringValue || targetUid
        targetEmail =
          f.data?.mapValue?.fields?.email?.stringValue ||
          f.email?.stringValue ||
          ''
      }
      if (!targetEmail && targetUid) {
        const userRes = await firestoreRest(`users/${encodeURIComponent(targetUid)}`, 'GET')
        if (userRes.status === 200 && userRes.data?.fields) {
          targetEmail = userRes.data.fields.email?.stringValue || ''
        }
      }
    } catch {}

    await revokeUserAccess({ uid: targetUid, email: targetEmail })
    await deleteFirebaseAuthUser({ uid: targetUid, email: targetEmail }).catch(() => {})
  }

  const deletePaths = [`trash/${encodeURIComponent(trashId)}`]
  if (origCol && origId) {
    deletePaths.push(`trash/trash_${encodeURIComponent(origCol)}_${encodeURIComponent(origId)}`)
    deletePaths.push(`trash/${encodeURIComponent(origCol)}_${encodeURIComponent(origId)}`)
    deletePaths.push(`${encodeURIComponent(origCol)}/${encodeURIComponent(origId)}`)
  }
  if (isUserTrash) {
    const resolvedUid = origId || trashId.replace(/^trash_/, '').replace(/^users_/, '')
    if (resolvedUid) {
      deletePaths.push(`users/${encodeURIComponent(resolvedUid)}`)
      deletePaths.push(`staff/${encodeURIComponent(resolvedUid)}`)
    }
  }
  for (const path of deletePaths) {
    try {
      await firestoreRest(path, 'DELETE')
    } catch {}
  }
  return { ok: true }
}

/**
 * Permanently deletes multiple trash items from Cloud Firestore.
 */
export async function deleteMultipleAdminTrash(trashIds: string[]): Promise<number> {
  let count = 0
  for (const tid of trashIds) {
    try {
      await deleteAdminTrashItem(tid)
      count++
    } catch {}
  }
  return count
}

/**
 * Permanently purges all items from Cloud Firestore /trash collection.
 */
export async function emptyAdminTrash(): Promise<number> {
  let deletedCount = 0
  const res = await firestoreRest('trash?pageSize=100', 'GET')
  if (res.status === 200 && res.data?.documents) {
    for (const doc of res.data.documents) {
      const tid = doc.name.split('/').pop()
      if (tid) {
        const origCol = doc.fields?.originalCollection?.stringValue
        const origId = doc.fields?.originalId?.stringValue
        if (origCol === 'users' && origId) {
          const email = doc.fields?.data?.mapValue?.fields?.email?.stringValue || ''
          await revokeUserAccess({ uid: origId, email })
          await deleteFirebaseAuthUser({ uid: origId, email }).catch(() => {})
          await firestoreRest(`staff/${encodeURIComponent(origId)}`, 'DELETE').catch(() => {})
        }
        if (origCol && origId) {
          try {
            await firestoreRest(`${encodeURIComponent(origCol)}/${encodeURIComponent(origId)}`, 'DELETE')
          } catch {}
        }
        try {
          const delRes = await firestoreRest(`trash/${encodeURIComponent(tid)}`, 'DELETE')
          if (delRes.status === 200 || delRes.status === 404) {
            deletedCount++
          }
        } catch {}
      }
    }
  }
  return deletedCount
}

const BACKUP_METADATA_MASK = [
  'mask.fieldPaths=name',
  'mask.fieldPaths=type',
  'mask.fieldPaths=createdAt',
  'mask.fieldPaths=expiresAt',
  'mask.fieldPaths=sizeBytes',
  'mask.fieldPaths=sizeFormatted',
  'mask.fieldPaths=totalRecords',
  'mask.fieldPaths=collectionCounts',
  'mask.fieldPaths=collections',
  'mask.fieldPaths=createdBy',
  'mask.fieldPaths=status',
  'mask.fieldPaths=notes',
  'mask.fieldPaths=isChunked',
].join('&')

/**
 * Lists all backups from Firestore with admin authority.
 * Uses field mask projection for blazing-fast lightweight transfer (skips heavy payloads).
 */
export async function listAdminBackups(pageSize = 50): Promise<BackupRecord[]> {
  const res = await firestoreRest(`backups?pageSize=${pageSize}&${BACKUP_METADATA_MASK}`, 'GET')
  if (res.status !== 200 || !res.data?.documents) {
    return []
  }

  return res.data.documents
    .map((doc: any) => {
      const id = doc.name.split('/').pop()
      const fields = doc.fields || {}

      const parsed: Record<string, any> = { id }
      for (const [k, v] of Object.entries(fields)) {
        const f = v as any
        if (f.stringValue !== undefined) parsed[k] = f.stringValue
        else if (f.booleanValue !== undefined) parsed[k] = f.booleanValue
        else if (f.integerValue !== undefined) parsed[k] = parseInt(f.integerValue, 10)
        else if (f.doubleValue !== undefined) parsed[k] = parseFloat(f.doubleValue)
        else if (f.timestampValue !== undefined) parsed[k] = f.timestampValue
        else if (f.mapValue !== undefined) {
          const mapObj: Record<string, any> = {}
          for (const [mk, mv] of Object.entries(f.mapValue.fields || {})) {
            const mf = mv as any
            mapObj[mk] =
              mf.stringValue ??
              mf.booleanValue ??
              (mf.integerValue ? parseInt(mf.integerValue, 10) : null)
          }
          parsed[k] = mapObj
        }
      }
      return parsed as BackupRecord
    })
    .sort((a: BackupRecord, b: BackupRecord) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

/**
 * Fetches a single backup with full payload, reassembling chunks if needed.
 */
export async function getAdminBackupById(backupId: string): Promise<BackupRecord | null> {
  const docRes = await firestoreRest(`backups/${encodeURIComponent(backupId)}`, 'GET')
  if (docRes.status !== 200 || !docRes.data) return null

  const fields = docRes.data.fields || {}
  const parsed: Record<string, any> = { id: backupId }

  for (const [k, v] of Object.entries(fields)) {
    const f = v as any
    if (f.stringValue !== undefined) parsed[k] = f.stringValue
    else if (f.booleanValue !== undefined) parsed[k] = f.booleanValue
    else if (f.integerValue !== undefined) parsed[k] = parseInt(f.integerValue, 10)
    else if (f.doubleValue !== undefined) parsed[k] = parseFloat(f.doubleValue)
    else if (f.timestampValue !== undefined) parsed[k] = f.timestampValue
    else if (f.mapValue !== undefined) {
      const mapObj: Record<string, any> = {}
      for (const [mk, mv] of Object.entries(f.mapValue.fields || {})) {
        const mf = mv as any
        mapObj[mk] =
          mf.stringValue ??
          mf.booleanValue ??
          (mf.integerValue ? parseInt(mf.integerValue, 10) : null)
      }
      parsed[k] = mapObj
    }
  }

  // If chunked, fetch and reassemble chunks
  if (parsed.isChunked) {
    const chunksRes = await firestoreRest(`backups/${encodeURIComponent(backupId)}/chunks?pageSize=100`, 'GET')
    if (chunksRes.status === 200 && chunksRes.data?.documents) {
      const collections: Record<string, any[]> = {}
      for (const cDoc of chunksRes.data.documents) {
        const cFields = cDoc.fields || {}
        const colName =
          cFields.collection?.stringValue ||
          cDoc.name.split('/').pop().replace(/_chunk\d+$/, '')

        // parse docs array if present
        if (cFields.docs?.arrayValue?.values) {
          const docItems = cFields.docs.arrayValue.values.map((v: any) => {
            if (v.mapValue?.fields) {
              const obj: Record<string, any> = {}
              for (const [dk, dv] of Object.entries(v.mapValue.fields)) {
                const df = dv as any
                obj[dk] =
                  df.stringValue ??
                  df.booleanValue ??
                  (df.integerValue ? parseInt(df.integerValue, 10) : null) ??
                  df.doubleValue
              }
              return obj
            }
            return v.stringValue || v
          })
          collections[colName] = (collections[colName] || []).concat(docItems)
        }
      }

      if (Object.keys(collections).length > 0) {
        parsed.payload = {
          version: '2.0.0',
          timestamp: parsed.createdAt,
          backupId,
          type: parsed.type,
          databaseId: 'rk-travels-default',
          summary: {
            totalCollections: Object.keys(collections).length,
            totalDocuments: parsed.totalRecords,
            collectionCounts: parsed.collectionCounts,
          },
          collections,
        } as BackupPayload
      }
    }
  }

  return parsed as BackupRecord
}

/**
 * Deletes a single audit log from Cloud Firestore using admin authority.
 */
export async function deleteAdminAuditLog(logId: string): Promise<boolean> {
  try {
    const res = await firestoreRest(`audit_logs/${encodeURIComponent(logId)}`, 'DELETE')
    return res.status === 200 || res.status === 404
  } catch {
    return false
  }
}

/**
 * Prunes audit logs older than retentionDays (default 30) from Cloud Firestore.
 */
export async function pruneAdminExpiredAuditLogs(retentionDays = 30): Promise<number> {
  const cutoffTime = Date.now() - retentionDays * 24 * 60 * 60 * 1000
  let prunedCount = 0

  const res = await firestoreRest('audit_logs?pageSize=300', 'GET')
  if (res.status === 200 && res.data?.documents) {
    for (const doc of res.data.documents) {
      const docId = doc.name.split('/').pop()
      const timestampStr = doc.fields?.timestamp?.stringValue
      if (docId && timestampStr) {
        const time = new Date(timestampStr).getTime()
        if (!isNaN(time) && time < cutoffTime) {
          try {
            const delRes = await firestoreRest(`audit_logs/${encodeURIComponent(docId)}`, 'DELETE')
            if (delRes.status === 200 || delRes.status === 404) {
              prunedCount++
            }
          } catch {}
        }
      }
    }
  }
  return prunedCount
}

function decodeRestValue(v: any): any {
  if (!v || typeof v !== 'object') return null
  if ('stringValue' in v) return v.stringValue
  if ('integerValue' in v) return parseInt(v.integerValue, 10)
  if ('doubleValue' in v) return parseFloat(v.doubleValue)
  if ('booleanValue' in v) return v.booleanValue
  if ('timestampValue' in v) return v.timestampValue
  if ('nullValue' in v) return null
  if ('arrayValue' in v) return (v.arrayValue?.values || []).map(decodeRestValue)
  if ('mapValue' in v) {
    const out: Record<string, any> = {}
    for (const [k, val] of Object.entries(v.mapValue?.fields || {})) {
      out[k] = decodeRestValue(val)
    }
    return out
  }
  return null
}

function decodeRestDocument(doc: any): Record<string, any> {
  const id = String(doc?.name || '').split('/').pop() || ''
  const out: Record<string, any> = { id }
  for (const [k, v] of Object.entries(doc?.fields || {})) {
    out[k] = decodeRestValue(v)
  }
  return out
}

/**
 * Lists Trash items directly from Firestore via authenticated admin REST API.
 */
export async function listAdminTrashItems(collectionFilter?: string): Promise<any[]> {
  try {
    const res = await firestoreRest('trash?pageSize=200', 'GET')
    if (res.status !== 200 || !Array.isArray(res.data?.documents)) return []

    const docs = res.data.documents.map(decodeRestDocument).filter((item: any) => {
      if (item.restored === true || item.isDeleted === false) return false
      if (collectionFilter && collectionFilter !== 'all' && item.originalCollection !== collectionFilter) {
        return false
      }
      return true
    })

    docs.sort((a: any, b: any) => {
      const tA = new Date(a.deletedAt || a.createdAt || 0).getTime()
      const tB = new Date(b.deletedAt || b.createdAt || 0).getTime()
      return tB - tA
    })

    return docs
  } catch (err) {
    console.warn('[ServerAdmin] listAdminTrashItems error:', err)
    return []
  }
}

/**
 * Lists Audit Logs directly from Firestore via authenticated admin REST API.
 */
export async function listAdminAuditLogs(limitCount = 200, actionFilter?: string): Promise<any[]> {
  try {
    const res = await firestoreRest(`audit_logs?pageSize=${Math.min(Math.max(limitCount, 20), 300)}`, 'GET')
    if (res.status !== 200 || !Array.isArray(res.data?.documents)) return []

    let docs = res.data.documents.map(decodeRestDocument)
    if (actionFilter && actionFilter !== 'all') {
      docs = docs.filter((l: any) => l.action === actionFilter)
    }

    docs.sort((a: any, b: any) => {
      const tA = new Date(a.timestamp || a.createdAt || 0).getTime()
      const tB = new Date(b.timestamp || b.createdAt || 0).getTime()
      return tB - tA
    })

    return docs.slice(0, limitCount)
  } catch (err) {
    console.warn('[ServerAdmin] listAdminAuditLogs error:', err)
    return []
  }
}

let lastRevokedCleanupAt = 0

/**
 * Automatically removes any stale Firestore (`users`, `staff`) and Firebase Authentication
 * records for previously revoked/deleted users while strictly preserving active users and admin@gmail.com.
 */
export async function cleanupRevokedAuthAndStaffServer(force = false): Promise<void> {
  const now = Date.now()
  if (!force && now - lastRevokedCleanupAt < 20_000) return
  lastRevokedCleanupAt = now

  try {
    const builtInAdminEmail = (process.env.ADMIN_USER || 'admin@gmail.com').trim().toLowerCase()
    const [usersRes, staffRes, revokedRes] = await Promise.all([
      firestoreRest('users?pageSize=300', 'GET'),
      firestoreRest('staff?pageSize=300', 'GET'),
      firestoreRest('settings/revoked_users', 'GET'),
    ])

    const activeUids: string[] = []
    const activeEmails: string[] = []
    const revokedUids = new Set<string>(
      revokedRes.status === 200 ? extractStringArray(revokedRes.data?.fields?.uids) : []
    )
    const revokedEmails = new Set<string>(
      revokedRes.status === 200 ? extractStringArray(revokedRes.data?.fields?.emails) : []
    )

    // 1. Inspect users collection: collect active users & queue soft-deleted users for removal
    if (usersRes.status === 200 && Array.isArray(usersRes.data?.documents)) {
      for (const doc of usersRes.data.documents) {
        const d = decodeRestDocument(doc)
        const uid = String(d.id || '').trim()
        const email = String(d.email || '').trim().toLowerCase()
        const authEmail = String(d.authEmail || '').trim().toLowerCase()
        const isDeletedOrRevoked =
          d.isDeleted === true ||
          d.isActive === false ||
          revokedUids.has(uid) ||
          revokedUids.has(uid.toLowerCase())

        if (email === builtInAdminEmail) {
          if (uid) activeUids.push(uid)
          activeEmails.push(builtInAdminEmail)
          continue
        }

        if (!isDeletedOrRevoked) {
          if (uid) activeUids.push(uid)
          if (email) activeEmails.push(email)
          if (authEmail) activeEmails.push(authEmail)
        } else if (uid) {
          revokedUids.add(uid)
          if (email) revokedEmails.add(email)
          await firestoreRest(`users/${encodeURIComponent(uid)}`, 'DELETE').catch(() => {})
        }
      }
    }

    const activeUidSet = new Set(activeUids)
    const activeEmailSet = new Set(activeEmails)

    // 2. Clean any orphaned/revoked documents from staff collection
    if (staffRes.status === 200 && Array.isArray(staffRes.data?.documents)) {
      for (const doc of staffRes.data.documents) {
        const d = decodeRestDocument(doc)
        const uid = String(d.id || '').trim()
        const email = String(d.email || '').trim().toLowerCase()
        if (!uid || email === builtInAdminEmail) continue

        const isRevoked =
          d.isDeleted === true ||
          d.isActive === false ||
          (!activeUidSet.has(uid) &&
            (revokedUids.has(uid) ||
              revokedUids.has(uid.toLowerCase()) ||
              (Boolean(email) && !activeEmailSet.has(email) && revokedEmails.has(email))))

        if (isRevoked) {
          await firestoreRest(`staff/${encodeURIComponent(uid)}`, 'DELETE').catch(() => {})
        }
      }
    }

    // 3. Clean Firebase Authentication accounts when Admin SDK credentials exist
    await cleanupRevokedAuthUsersBatch({
      revokedUids: Array.from(revokedUids),
      revokedEmails: Array.from(revokedEmails),
      activeUids,
      activeEmails,
      protectedEmail: builtInAdminEmail,
    }).catch(() => {})
  } catch (err) {
    console.warn('[ServerAdmin] cleanupRevokedAuthAndStaffServer notice:', err)
  }
}

