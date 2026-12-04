import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  arrayUnion,
  collection,
  query,
  where,
  getDocs,
  limit,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import type { UserProfile } from '@/types'
import { isDeleted, markAsDeleted } from '@/lib/storage-sync'
import { moveToTrash } from './trash.service'

const COLLECTION = 'users'

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const docRef = doc(db, COLLECTION, uid)
    const snap = await getDoc(docRef)
    if (!snap.exists()) return null
    const data = snap.data() as UserProfile
    if (!data.email || !data.email.trim()) {
      const cleanUser = String(data.userId || data.displayName || '').trim().replace(/@.*$/, '').toLowerCase()
      if (cleanUser) {
        data.email = `${cleanUser}@gmail.com`
        updateDoc(docRef, { email: data.email }).catch(() => {})
      }
    }
    return data
  } catch (err) {
    console.warn(`[Users] Error fetching user profile for ${uid}:`, err)
    return null
  }
}

export async function createStaffRecord(
  uid: string,
  staffData: {
    displayName?: string
    email?: string
    userId?: string
    phone?: string
  }
): Promise<void> {
  const now = new Date().toISOString()
  const cleanId = (staffData.userId || staffData.displayName || staffData.email?.split('@')[0] || '').toUpperCase()
  const fallbackEmail = cleanId ? `${cleanId.toLowerCase()}@gmail.com` : ''
  const email = staffData.email || fallbackEmail
  try {
    const staffDocRef = doc(db, 'staff', uid)
    await setDoc(
      staffDocRef,
      {
        uid,
        name: staffData.displayName || cleanId || 'Staff Member',
        displayName: staffData.displayName || cleanId || 'Staff Member',
        userId: cleanId,
        username: cleanId,
        email,
        phone: staffData.phone || '',
        role: 'staff',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      { merge: true }
    )
  } catch (err) {
    console.warn('[Staff] Error creating staff record in Firebase:', err)
  }
}

export async function createUserProfile(
  uid: string,
  profile: Partial<UserProfile>
): Promise<UserProfile> {
  const now = new Date().toISOString()
  const role = profile.role || 'staff'
  const cleanUserId = (profile.userId || profile.displayName || profile.email?.split('@')[0] || '').toUpperCase()
  const rawEmail = String(profile.email || '').trim().toLowerCase()
  const email = rawEmail || (cleanUserId ? `${cleanUserId.toLowerCase()}@gmail.com` : '')
  const newProfile: UserProfile = {
    uid,
    email,
    ...(profile.authEmail ? { authEmail: String(profile.authEmail).trim().toLowerCase() } : {}),
    displayName: profile.displayName || cleanUserId || 'User',
    role,
    userId: cleanUserId,
    isActive: profile.isActive !== undefined ? profile.isActive : true,
    isDeleted: false,
    phone: profile.phone || '',
    createdAt: now,
    updatedAt: now,
  }

  try {
    const docRef = doc(db, COLLECTION, uid)
    await setDoc(docRef, newProfile, { merge: true })

    // Also persist a new staff record in Firebase Firestore if role is staff
    if (role === 'staff') {
      await createStaffRecord(uid, {
        displayName: newProfile.displayName,
        email: newProfile.email,
        userId: newProfile.userId,
        phone: newProfile.phone,
      })
    }

    return newProfile
  } catch (err) {
    console.warn('[Users] Error creating user profile:', err)
    return newProfile
  }
}

export async function updateUserProfile(
  uid: string,
  data: Partial<UserProfile>
): Promise<void> {
  try {
    const docRef = doc(db, COLLECTION, uid)
    await updateDoc(docRef, {
      ...data,
      updatedAt: new Date().toISOString(),
    })
  } catch (err) {
    console.warn(`[Users] Error updating user profile for ${uid}:`, err)
  }
}

export async function findUserByUsername(username: string): Promise<UserProfile | null> {
  try {
    const upper = username.trim().toUpperCase()
    const q = query(
      collection(db, COLLECTION),
      where('userId', '==', upper),
      limit(5)
    )
    const snap = await getDocs(q)
    for (const d of snap.docs) {
      const data = d.data() as UserProfile
      if (!data.isDeleted && data.isActive !== false) {
        return data
      }
    }
    return null
  } catch (err) {
    console.warn(`[Users] Error finding user by username ${username}:`, err)
    return null
  }
}

export async function getAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(collection(db, COLLECTION))
    return snap.docs
      .filter((d) => {
        const data = d.data() as Partial<UserProfile>
        return !data.isDeleted && !isDeleted('users', d.id)
      })
      .map(d => {
        const data = d.data() as Partial<UserProfile>
        const rawEmail = String(data.email || '').trim()
        const cleanUser = String(data.userId || data.displayName || (data as any).name || (data as any).username || d.id || '')
          .trim()
          .replace(/@gmail\.com$/i, '')
          .replace(/@.*$/, '')
          .toLowerCase()
        const fallbackEmail = cleanUser && !cleanUser.startsWith('usr_') ? `${cleanUser}@gmail.com` : ''
        const email = rawEmail || fallbackEmail

        if (!rawEmail && fallbackEmail && d.id) {
          updateDoc(d.ref, { email: fallbackEmail }).catch(() => {})
        }

        return {
          uid: d.id,
          ...data,
          email,
        } as UserProfile
      })
  } catch (err) {
    console.warn('[Users] Error listing users:', err)
    return []
  }
}

export interface UserAccessCheckResult {
  allowed: boolean
  reason?: string
  profile: UserProfile | null
}

/**
 * Verifies whether a signed-in Firebase Auth user is active and authorized to access the portal.
 * Blocks users who have been deleted, moved to Trash, blocked, or removed from the Users Directory.
 */
export async function checkUserAccountAccess(
  uid: string,
  email?: string | null
): Promise<UserAccessCheckResult> {
  const cleanEmail = String(email || '').trim().toLowerCase()
  const normalizedUid = String(uid || '').trim().toLowerCase()
  const isBuiltInAdmin = cleanEmail === 'admin@gmail.com'

  try {
    // 1. Check direct users/{uid} document first — an active profile in Users Directory is authoritative
    const directSnap = await getDoc(doc(db, COLLECTION, uid))
    if (directSnap.exists()) {
      const directProfile = { uid: directSnap.id, ...(directSnap.data() as Omit<UserProfile, 'uid'>) } as UserProfile
      if (directProfile.isDeleted || directProfile.isActive === false) {
        return {
          allowed: false,
          reason: 'This account has been deleted or blocked by the administrator.',
          profile: null,
        }
      }
      return { allowed: true, profile: directProfile }
    }

    // 2. No direct users/{uid} doc: check revoked_users.uids for this exact UID
    let revokedEmails: string[] = []
    try {
      const revokedSnap = await getDoc(doc(db, 'settings', 'revoked_users'))
      if (revokedSnap.exists()) {
        const revokedData = revokedSnap.data() || {}
        revokedEmails = Array.isArray(revokedData.emails)
          ? revokedData.emails.map((e: unknown) => String(e).trim().toLowerCase())
          : []
        const revokedUids: string[] = Array.isArray(revokedData.uids)
          ? revokedData.uids.map((u: unknown) => String(u).trim().toLowerCase())
          : []

        if (normalizedUid && revokedUids.includes(normalizedUid)) {
          return {
            allowed: false,
            reason: 'This account has been deleted or disabled by the administrator.',
            profile: null,
          }
        }
      }
    } catch {}

    // 3. Check if this UID is sitting in Trash
    try {
      const [trashA, trashB] = await Promise.all([
        getDoc(doc(db, 'trash', `users_${uid}`)),
        getDoc(doc(db, 'trash', `trash_users_${uid}`)),
      ])
      const trashDoc = trashA.exists() ? trashA.data() : trashB.exists() ? trashB.data() : null
      if (trashDoc && trashDoc.restored !== true && trashDoc.isDeleted !== false) {
        return {
          allowed: false,
          reason: 'This account has been deleted by the administrator.',
          profile: null,
        }
      }
    } catch {}

    // 4. Scan users collection for matching email (e.g. admin pre-created usr_... doc)
    const allUsersSnap = await getDocs(collection(db, COLLECTION))
    let matchingActiveDoc: UserProfile | null = null
    let matchingDisabledDoc = false
    for (const d of allUsersSnap.docs) {
      const data = d.data() as Partial<UserProfile>
      const docEmail = String(data.email || '').trim().toLowerCase()
      const docAuthEmail = String(data.authEmail || '').trim().toLowerCase()
      const docUserId = String(data.userId || '').trim().toLowerCase()
      const matchesEmail =
        Boolean(cleanEmail) &&
        (docEmail === cleanEmail ||
          docAuthEmail === cleanEmail ||
          (Boolean(docUserId) && `${docUserId}@gmail.com` === cleanEmail))

      if (matchesEmail) {
        if (data.isDeleted || data.isActive === false) {
          matchingDisabledDoc = true
        } else if (!matchingActiveDoc) {
          matchingActiveDoc = { uid: d.id, ...data } as UserProfile
        }
      }
    }

    if (matchingActiveDoc) {
      // Admin pre-created user (e.g. usr_...) logging in for the first time with Firebase Auth
      const linked = await createUserProfile(uid, {
        email: matchingActiveDoc.email || cleanEmail,
        authEmail: cleanEmail || matchingActiveDoc.authEmail || matchingActiveDoc.email,
        displayName: matchingActiveDoc.displayName,
        role: matchingActiveDoc.role || 'staff',
        userId: matchingActiveDoc.userId,
        phone: matchingActiveDoc.phone,
        isActive: true,
      })
      return { allowed: true, profile: linked }
    }

    // 5. No active users doc found: check if email is in revoked_users.emails or disabled
    if (cleanEmail && revokedEmails.includes(cleanEmail)) {
      return {
        allowed: false,
        reason: 'This account has been deleted or disabled by the administrator.',
        profile: null,
      }
    }

    if (matchingDisabledDoc) {
      return {
        allowed: false,
        reason: 'This account has been deleted or blocked by the administrator.',
        profile: null,
      }
    }

    if (isBuiltInAdmin) {
      const adminProfile = await createUserProfile(uid, {
        email: cleanEmail,
        displayName: 'ADMIN',
        role: 'admin',
        userId: 'ADMIN',
        isActive: true,
      })
      return { allowed: true, profile: adminProfile }
    }

    // No active profile exists in Users Directory (deleted permanently or never authorized)
    return {
      allowed: false,
      reason: 'This account has been removed from the Users Directory. Please contact the administrator.',
      profile: null,
    }
  } catch (err) {
    console.warn(`[Users] Account access verification error for ${uid}:`, err)
    // Fall back to direct profile read if collection scan failed; server /api/auth/session also enforces check
    const profile = await getUserProfile(uid)
    if (profile && (profile.isDeleted || profile.isActive === false)) {
      return {
        allowed: false,
        reason: 'This account has been deleted or blocked by the administrator.',
        profile: null,
      }
    }
    return { allowed: true, profile }
  }
}

export async function deleteUserProfile(uid: string, emailHint?: string): Promise<void> {
  markAsDeleted('users', uid)
  const now = new Date().toISOString()
  let resolvedEmail = String(emailHint || '').trim().toLowerCase()
  let resolvedAuthEmail = ''

  try {
    let existingUserData: Record<string, any> | null = null
    const snap = await getDoc(doc(db, COLLECTION, uid))
    if (snap.exists()) {
      const data = snap.data() as Partial<UserProfile>
      existingUserData = { id: uid, ...data }
      if (!resolvedEmail && data.email) {
        resolvedEmail = String(data.email).trim().toLowerCase()
      }
      if (data.authEmail) {
        resolvedAuthEmail = String(data.authEmail).trim().toLowerCase()
      }
    }

    // Snapshot to Trash BEFORE removing documents from Firestore `users` and `staff`
    await moveToTrash(
      'users',
      uid,
      'User profile deleted',
      undefined,
      existingUserData || (resolvedEmail ? { id: uid, email: resolvedEmail } : undefined)
    ).catch(() => {})

    // Best-effort client write to settings/revoked_users (server DELETE /api/users/[id] also writes this)
    const rawUid = uid.trim()
    const normalizedUid = rawUid.toLowerCase()
    const revokeUpdate: Record<string, unknown> = { updatedAt: now }
    const emailsToRevoke = Array.from(new Set([resolvedEmail, resolvedAuthEmail].filter(Boolean)))
    if (emailsToRevoke.length > 0) revokeUpdate.emails = arrayUnion(...emailsToRevoke)
    if (rawUid && normalizedUid && rawUid !== normalizedUid) {
      revokeUpdate.uids = arrayUnion(rawUid, normalizedUid)
    } else if (rawUid) {
      revokeUpdate.uids = arrayUnion(rawUid)
    }
    await setDoc(doc(db, 'settings', 'revoked_users'), revokeUpdate, { merge: true }).catch(() => {})

    // Remove directly from Cloud Firestore `users` and `staff` collections
    await deleteDoc(doc(db, COLLECTION, uid)).catch(() => {})
    await deleteDoc(doc(db, 'staff', uid)).catch(() => {})

    // Also remove any duplicate `users` and `staff` docs sharing the same email
    if (resolvedEmail) {
      const [allUsersSnap, allStaffSnap] = await Promise.all([
        getDocs(collection(db, COLLECTION)).catch(() => null),
        getDocs(collection(db, 'staff')).catch(() => null),
      ])
      if (allUsersSnap) {
        for (const d of allUsersSnap.docs) {
          const dEmail = String((d.data() as Partial<UserProfile>).email || '').trim().toLowerCase()
          if (d.id !== uid && dEmail === resolvedEmail) {
            markAsDeleted('users', d.id)
            await deleteDoc(d.ref).catch(() => {})
          }
        }
      }
      if (allStaffSnap) {
        for (const s of allStaffSnap.docs) {
          const sEmail = String((s.data() as Record<string, any>).email || '').trim().toLowerCase()
          if (s.id === uid || sEmail === resolvedEmail) {
            await deleteDoc(s.ref).catch(() => {})
          }
        }
      }
    }
  } catch (err) {
    console.warn(`[Users] Error soft-deleting user profile for ${uid}:`, err)
  }
}

