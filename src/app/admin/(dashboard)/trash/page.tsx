import { listAdminTrashItems } from '@/lib/firebase/server-admin'
import TrashClient from './trash-client'

export const dynamic = 'force-dynamic'

export default async function TrashPage() {
  const initialTrash = await Promise.race([
    listAdminTrashItems(),
    new Promise<any[]>((resolve) => setTimeout(() => resolve([]), 3000)),
  ]).catch(() => [])

  return <TrashClient initialItems={initialTrash} />
}

