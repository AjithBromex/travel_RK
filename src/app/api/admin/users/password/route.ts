import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminAuth } from '@/lib/admin/auth-check'
import { invalidateAdminStoreCache } from '@/lib/admin/store'
import { adminSetUserPasswordServer } from '@/lib/firebase/server-admin'

export async function POST(req: NextRequest) {
  const { authorized } = verifyAdminAuth(req)
  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const id = String(body?.id || '').trim()
    const newPassword = String(body?.newPassword || '')

    if (!id) {
      return NextResponse.json({ error: 'User ID is required.' }, { status: 400 })
    }
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: 'New password must be at least 6 characters.' },
        { status: 400 }
      )
    }

    const result = await adminSetUserPasswordServer({
      targetId: id,
      newPassword,
    })

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || 'Failed to update password.' },
        { status: 400 }
      )
    }

    invalidateAdminStoreCache('users')
    return NextResponse.json(result)
  } catch (err: any) {
    console.error('[API/admin/users/password] POST failed:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to update user password.' },
      { status: 500 }
    )
  }
}
