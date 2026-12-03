import { NextResponse, type NextRequest } from 'next/server';
import { SLUGS } from '@/lib/admin/modules';
import { updateRow, deleteRow } from '@/lib/admin/store';
import { verifyAdminAuth } from '@/lib/admin/auth-check';

export const dynamic = 'force-dynamic';
const nf = (m: string) => NextResponse.json({ error: m }, { status: 404 });

interface RouteContext {
  params: Promise<{ module: string; id: string }>;
}

export async function PUT(req: NextRequest, { params }: RouteContext) {
  const auth = verifyAdminAuth(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.reason || 'Unauthorized' }, { status: 401 });
  }

  const { module: slug, id } = await params;
  if (!SLUGS.includes(slug)) return nf('Unknown module');
  try {
    const body = await req.json();
    const row = await updateRow(slug, id, body);
    return row ? NextResponse.json(row) : nf('Record not found');
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  const auth = verifyAdminAuth(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.reason || 'Unauthorized' }, { status: 401 });
  }

  const { module: slug, id } = await params;
  if (!SLUGS.includes(slug)) return nf('Unknown module');
  const body = await req.json().catch(() => ({}));
  const ok = await deleteRow(slug, id, body);
  return ok ? NextResponse.json({ ok: true }) : nf('Record not found');
}
