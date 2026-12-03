const PROJECT_ID =
  process.env.FIREBASE_ADMIN_PROJECT_ID ||
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
  'rk-travels-1f4f3'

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
export async function deleteFirebaseAuthUser(params: {
  uid?: string
  email?: string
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
    const uid = String(params.uid || '').trim()
    const email = String(params.email || '').trim().toLowerCase()

    if (uid && !uid.startsWith('usr_')) {
      try {
        const rec = await adminAuth.getUser(uid)
        if (rec?.uid) uidsToDelete.add(rec.uid)
      } catch (err: any) {
        if (err?.code !== 'auth/user-not-found') {
          console.warn(`[FirebaseAdminSDK] getUser(${uid}) notice:`, err?.message || err)
        }
      }
    }

    if (email) {
      try {
        const rec = await adminAuth.getUserByEmail(email)
        if (rec?.uid) uidsToDelete.add(rec.uid)
      } catch (err: any) {
        if (err?.code !== 'auth/user-not-found') {
          console.warn(`[FirebaseAdminSDK] getUserByEmail(${email}) notice:`, err?.message || err)
        }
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
 * Updates a user's Firebase Authentication password directly via Admin SDK
 * when Service Account credentials are configured (works without email verification).
 */
export async function updateFirebaseAuthPassword(params: {
  uid?: string
  email?: string
  newPassword: string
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

    await adminAuth.updateUser(targetUid, { password: params.newPassword })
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
