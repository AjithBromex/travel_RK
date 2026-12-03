import AdminDashboardClient from '@/components/admin/AdminDashboardClient';
import { listRows } from '@/lib/admin/store';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const [trips, payments, expenses, cash, reminders, vehicles] = await Promise.all([
    listRows('trips').catch(() => []),
    listRows('payments').catch(() => []),
    listRows('expenses').catch(() => []),
    listRows('cashbook').catch(() => []),
    listRows('reminders').catch(() => []),
    listRows('vehicles').catch(() => []),
  ]);

  return (
    <AdminDashboardClient
      initialData={{
        trips,
        payments,
        expenses,
        cash,
        reminders,
        vehicles,
      }}
    />
  );
}
