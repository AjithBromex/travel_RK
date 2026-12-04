import { FIREBASE_PROJECT_ID } from './env'

const PROJECT_ID = FIREBASE_PROJECT_ID

function parseServiceAccountFromEnv(): Record<string, any> | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim()
  if (raw) {
    try {
      if (raw.startsWith('{')) {
        return JSON.parse(raw)
      }
      const decoded = Buffer.from(raw, 'base64').toString('utf8')
      if (decoded.trim().startsWith('{')) {
        return JSON.parse(decoded)
      }
    } catch (err) {
      console.warn('[FirebaseAdminSDK] Failed to parse FIREBASE_SERVICE_ACCOUNT_KEY:', err)
    }
  }

  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim()
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n').trim()
  if (clientEmail && privateKey) {
    return {
      projectId: PROJECT_ID,
      clientEmail,
      privateKey,
    }
  }

  return null
}

export function hasFirebaseAdminSdkConfig(): boolean {
  return Boolean(parseServiceAccountFromEnv() || process.env.GOOGLE_APPLICATION_CREDENTIALS)
}

async function getAdminAuthInstance() {
  if (!hasFirebaseAdminSdkConfig()) {
    return null
  }

  const [{ getApps, initializeApp, cert, applicationDefault }, { getAuth }] = await Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/auth'),
  ])

  let app = getApps().find((a) => a.name === 'rk-admin-sdk')
  if (!app) {
    const sa = parseServiceAccountFromEnv()
    if (sa) {
      app = initializeApp(
        {
          credential: cert(sa as any),
          projectId: sa.project_id || sa.projectId || PROJECT_ID,
        },
        'rk-admin-sdk'
      )
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      app = initializeApp(
        {
          credential: applicationDefault(),
          projectId: PROJECT_ID,
        },
        'rk-admin-sdk'
      )
    }
  }

  if (!app) {
    return null
  }

  return getAuth(app)
}

/**
 * Deletes a user account from Firebase Authentication so the deleted email/password
 * can no longer sign in AND a new user can freshly register using that same email.
 * Uses lazy dynamic import so firebase-admin is never loaded unless service account credentials exist.
 */
function matchesEmailOrAlias(authEmail: string, targetEmail: string): boolean {
  const a = authEmail.trim().toLowerCase()
  const t = targetEmail.trim().toLowerCase()
  if (!a || !t || !a.includes('@') || !t.includes('@')) return false
  if (a === t) return true
  const [aLocal, aDom] = a.split('@')
  const [tLocal, tDom] = t.split('@')
  if (aDom !== tDom) return false
  return aLocal.split('+')[0] === tLocal.split('+')[0]
}

export async function deleteFirebaseAuthUser(params: {
  uid?: string
  email?: string
  excludeUids?: string[]
}): Promise<{ deleted: boolean; uidsDeleted: string[]; configured: boolean; reason?: string }> {
  if (!hasFirebaseAdminSdkConfig()) {
    return {
      deleted: false,
      uidsDeleted: [],
      configured: false,
      reason: 'Firebase Admin Service Account credentials are not configured.',
    }
  }

  try {
    const adminAuth = await getAdminAuthInstance()
    if (!adminAuth) {
      return {
        deleted: false,
        uidsDeleted: [],
        configured: false,
        reason: 'Could not initialize Firebase Admin SDK.',
      }
    }
    const uidsToDelete = new Set<string>()
    const excluded = new Set((params.excludeUids || []).map((u) => String(u).trim()).filter(Boolean))
    const uid = String(params.uid || '').trim()
    const email = String(params.email || '').trim().toLowerCase()

    if (uid && !uid.startsWith('usr_') && !excluded.has(uid)) {
      try {
        const rec = await adminAuth.getUser(uid)
        if (rec?.uid && !excluded.has(rec.uid)) uidsToDelete.add(rec.uid)
      } catch (err: any) {
        if (err?.code !== 'auth/user-not-found') {
          console.warn(`[FirebaseAdminSDK] getUser(${uid}) notice:`, err?.message || err)
        }
      }
    }

    if (email) {
      try {
        const rec = await adminAuth.getUserByEmail(email)
        if (rec?.uid && !excluded.has(rec.uid)) uidsToDelete.add(rec.uid)
      } catch (err: any) {
        if (err?.code !== 'auth/user-not-found') {
          console.warn(`[FirebaseAdminSDK] getUserByEmail(${email}) notice:`, err?.message || err)
        }
      }

      // Also scan for alias auth accounts sharing the same base email (e.g. name+suffix@gmail.com)
      try {
        let nextPageToken: string | undefined
        do {
          const listRes = await adminAuth.listUsers(1000, nextPageToken)
          for (const u of listRes.users) {
            const uEmail = String(u.email || '').trim().toLowerCase()
            if (
              u.uid &&
              !excluded.has(u.uid) &&
              uEmail !== 'admin@gmail.com' &&
              matchesEmailOrAlias(uEmail, email)
            ) {
              uidsToDelete.add(u.uid)
            }
          }
          nextPageToken = listRes.pageToken
        } while (nextPageToken)
      } catch (err: any) {
        console.warn('[FirebaseAdminSDK] listUsers alias scan notice:', err?.message || err)
      }
    }

    const deletedList: string[] = []
    for (const targetUid of uidsToDelete) {
      try {
        await adminAuth.deleteUser(targetUid)
        deletedList.push(targetUid)
      } catch (err: any) {
        console.warn(`[FirebaseAdminSDK] deleteUser(${targetUid}) error:`, err?.message || err)
      }
    }

    return {
      deleted: true,
      uidsDeleted: deletedList,
      configured: true,
    }
  } catch (err: any) {
    console.warn('[FirebaseAdminSDK] Auth deletion warning:', err?.message || err)
    return {
      deleted: false,
      uidsDeleted: [],
      configured: true,
      reason: err?.message || 'Firebase Admin Auth deletion failed.',
    }
  }
}

/**
 * Bulk-deletes Firebase Auth accounts belonging to previously revoked UIDs or emails
 * while strictly protecting any currently active UIDs, active emails, and admin@gmail.com.
 */
export async function cleanupRevokedAuthUsersBatch(params: {
  revokedUids: string[]
  revokedEmails: string[]
  activeUids: string[]
  activeEmails: string[]
  protectedEmail?: string
}): Promise<{ configured: boolean; uidsDeleted: string[] }> {
  if (!hasFirebaseAdminSdkConfig()) {
    return { configured: false, uidsDeleted: [] }
  }

  try {
    const adminAuth = await getAdminAuthInstance()
    if (!adminAuth) return { configured: false, uidsDeleted: [] }

    const activeUidSet = new Set(params.activeUids.map((u) => u.trim()).filter(Boolean))
    const activeEmailSet = new Set(params.activeEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
    const revokedUidSet = new Set(params.revokedUids.map((u) => u.trim()).filter(Boolean))
    const revokedEmailList = params.revokedEmails
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e && e !== 'admin@gmail.com' && e !== (params.protectedEmail || '').toLowerCase())

    const toDelete = new Set<string>()
    let nextPageToken: string | undefined
    do {
      const listRes = await adminAuth.listUsers(1000, nextPageToken)
      for (const u of listRes.users) {
        const uid = String(u.uid || '').trim()
        const email = String(u.email || '').trim().toLowerCase()
        if (!uid || activeUidSet.has(uid)) continue
        if (email === 'admin@gmail.com' || (params.protectedEmail && email === params.protectedEmail.toLowerCase())) {
          continue
        }

        const isRevokedUid = revokedUidSet.has(uid) || revokedUidSet.has(uid.toLowerCase())
        const matchesRevokedEmail =
          Boolean(email) &&
          !activeEmailSet.has(email) &&
          revokedEmailList.some(
            (re) => !activeEmailSet.has(re) && matchesEmailOrAlias(email, re)
          )

        if (isRevokedUid || matchesRevokedEmail) {
          toDelete.add(uid)
        }
      }
      nextPageToken = listRes.pageToken
    } while (nextPageToken)

    const deletedList: string[] = []
    for (const uid of toDelete) {
      try {
        await adminAuth.deleteUser(uid)
        deletedList.push(uid)
      } catch (err: any) {
        console.warn(`[FirebaseAdminSDK] cleanup deleteUser(${uid}) error:`, err?.message || err)
      }
    }

    return { configured: true, uidsDeleted: deletedList }
  } catch (err: any) {
    console.warn('[FirebaseAdminSDK] cleanupRevokedAuthUsersBatch warning:', err?.message || err)
    return { configured: true, uidsDeleted: [] }
  }
}

/**
 * Updates a user's Firebase Authentication password directly via Admin SDK
 * when Service Account credentials are configured (works without email verification).
 */
export async function updateFirebaseAuthPassword(params: {
  uid?: string
  email?: string
  newPassword: string
  ensureEnabled?: boolean
}): Promise<{ updated: boolean; uid?: string; configured: boolean; reason?: string }> {
  if (!hasFirebaseAdminSdkConfig()) {
    return {
      updated: false,
      configured: false,
      reason: 'Firebase Admin Service Account credentials are not configured.',
    }
  }

  try {
    const adminAuth = await getAdminAuthInstance()
    if (!adminAuth) {
      return {
        updated: false,
        configured: false,
        reason: 'Could not initialize Firebase Admin SDK.',
      }
    }

    const uid = String(params.uid || '').trim()
    const email = String(params.email || '').trim().toLowerCase()
    let targetUid: string | undefined

    if (uid && !uid.startsWith('usr_')) {
      try {
        const rec = await adminAuth.getUser(uid)
        if (rec?.uid) targetUid = rec.uid
      } catch (err: any) {
        if (err?.code !== 'auth/user-not-found') {
          console.warn(`[FirebaseAdminSDK] getUser(${uid}) notice:`, err?.message || err)
        }
      }
    }

    if (!targetUid && email) {
      try {
        const rec = await adminAuth.getUserByEmail(email)
        if (rec?.uid) targetUid = rec.uid
      } catch (err: any) {
        if (err?.code !== 'auth/user-not-found') {
          console.warn(`[FirebaseAdminSDK] getUserByEmail(${email}) notice:`, err?.message || err)
        }
      }
    }

    if (!targetUid) {
      return {
        updated: false,
        configured: true,
        reason: 'Firebase Auth user record not found.',
      }
    }

    const updatePayload: { password: string; disabled?: boolean } = {
      password: params.newPassword,
    }
    if (params.ensureEnabled) {
      updatePayload.disabled = false
    }
    await adminAuth.updateUser(targetUid, updatePayload)
    return {
      updated: true,
      uid: targetUid,
      configured: true,
    }
  } catch (err: any) {
    console.warn('[FirebaseAdminSDK] Auth password update warning:', err?.message || err)
    return {
      updated: false,
      configured: true,
      reason: err?.message || 'Firebase Admin Auth password update failed.',
    }
  }
}
