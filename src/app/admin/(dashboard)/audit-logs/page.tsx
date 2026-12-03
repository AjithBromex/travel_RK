import { listAdminAuditLogs } from '@/lib/firebase/server-admin'
import AuditLogsClient from './audit-logs-client'

export const dynamic = 'force-dynamic'

export default async function AuditLogsPage() {
  const initialLogs = await Promise.race([
    listAdminAuditLogs(150),
    new Promise<any[]>((resolve) => setTimeout(() => resolve([]), 3000)),
  ]).catch(() => [])

  return <AuditLogsClient initialLogs={initialLogs} />
}

