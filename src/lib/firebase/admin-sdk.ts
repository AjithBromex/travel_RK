import { getApps, initializeApp, cert, applicationDefault, type App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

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

function getOrInitAdminApp(): App | null {
  try {
    const existing = getApps().find((a) => a.name === 'rk-admin-sdk')
    if (existing) return existing

    const sa = parseServiceAccountFromEnv()
    if (sa) {
      return initializeApp(
        {
          credential: cert(sa as any),
          projectId: sa.project_id || sa.projectId || PROJECT_ID,
        },
        'rk-admin-sdk'
      )
    }

    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      return initializeApp(
        {
          credential: applicationDefault(),
          projectId: PROJECT_ID,
        },
        'rk-admin-sdk'
      )
    }
  } catch (err) {
    console.warn('[FirebaseAdminSDK] Initialization warning:', err)
  }
  return null
}

/**
 * Deletes a user account from Firebase Authentication so the deleted email/password
 * can no longer sign in AND a new user can freshly register using that same email.
 */
export async function deleteFirebaseAuthUser(params: {
  uid?: string
  email?: string
}): Promise<{ deleted: boolean; uidsDeleted: string[]; configured: boolean; reason?: string }> {
  const app = getOrInitAdminApp()
  if (!app) {
    return {
      deleted: false,
      uidsDeleted: [],
      configured: false,
      reason: 'Firebase Admin Service Account credentials are not configured.',
    }
  }

  const adminAuth = getAuth(app)
  const uidsToDelete = new Set<string>()
  const uid = String(params.uid || '').trim()
  const email = String(params.email || '').trim().toLowerCase()

  // Look up by UID if it looks like a real Firebase Auth UID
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

  // Also look up by email so admin-created user records (usr_...) also free the Firebase Auth email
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
}
