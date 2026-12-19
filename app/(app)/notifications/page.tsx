import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { NotificationInbox } from "@/components/notifications/notification-inbox";
import { withApiTenantContext } from "@/lib/tenant/api";
import { listBusinessNotifications } from "@/lib/services/notification-service";

export default async function NotificationsPage() {
  const result = await withApiTenantContext("manageConversations", (tx, context) => listBusinessNotifications(tx, context));
  if (result.kind !== "ok") redirect("/dashboard");
  return <div className="space-y-6"><div><div className="flex items-center gap-2 text-sm text-primary"><Bell className="size-4" /> Team</div><h1 className="mt-1 text-3xl font-semibold tracking-tight">Notifications</h1><p className="mt-2 text-sm text-muted-foreground">Private updates for your organization account.</p></div><NotificationInbox initialItems={result.value.items.map((item) => ({ ...item, createdAt: item.createdAt.toISOString(), readAt: item.readAt?.toISOString() ?? null }))} initialUnreadCount={result.value.unreadCount} /></div>;
}
