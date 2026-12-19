import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { ContactManager } from "@/components/contacts/contact-manager";
import { withTenantContext } from "@/lib/database/tenant-context";
import { listContactTags, listContacts } from "@/lib/services/contact-service";
import { hasPermission } from "@/lib/tenant/authorization";

export default async function ContactsPage() {
  const data = await withTenantContext({}, async (tx, context) => {
    if (!hasPermission(context.role, "manageConversations")) return null;
    const [contacts, tags] = await Promise.all([listContacts(tx, context, {}), listContactTags(tx, context)]);
    return { initialContacts: contacts, initialTags: tags, canManageTags: hasPermission(context.role, "manageContactTags") };
  });
  if (!data) redirect("/dashboard");
  return <div className="space-y-6"><PageHeader title="Contacts" description="Search customers, filter by tags, and organize follow-up across your inbox." /><ContactManager {...data} /></div>;
}
