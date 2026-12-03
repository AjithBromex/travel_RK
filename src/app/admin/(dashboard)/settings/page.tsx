import AdminSettingsClient from "./settings-client";
import { listRows } from "@/lib/admin/store";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const [users, vehicles, trips, payments, expenses, reminders] = await Promise.all([
    listRows("users").catch(() => []),
    listRows("vehicles").catch(() => []),
    listRows("trips").catch(() => []),
    listRows("payments").catch(() => []),
    listRows("expenses").catch(() => []),
    listRows("reminders").catch(() => []),
  ]);

  return (
    <AdminSettingsClient
      counts={{
        users: users.length,
        vehicles: vehicles.length,
        trips: trips.length,
        payments: payments.length,
        expenses: expenses.length,
        reminders: reminders.length,
      }}
      data={{
        users,
        vehicles,
        trips,
        payments,
        expenses,
        reminders,
      }}
    />
  );
}
