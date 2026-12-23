"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarRange, LayoutDashboard, MessageSquare, Settings2, Users, BrainCircuit, ShieldCheck, Workflow, Megaphone } from "lucide-react";

import { cn } from "@/lib/utils";
import { hasPermission, type Permission } from "@/lib/tenant/authorization";
import type { OrganizationRole } from "@/generated/prisma/client";

const items = [
  { href: "/dashboard", icon: LayoutDashboard, label: "Overview", permission: "viewAnalytics" },
  { href: "/conversations", icon: MessageSquare, label: "Chats", permission: "manageConversations" },
  { href: "/contacts", icon: Users, label: "Contacts", permission: "manageConversations" },
  { href: "/campaigns", icon: Megaphone, label: "Campaigns", permission: "manageConversations" },
  { href: "/leads", icon: Users, label: "Leads", permission: "viewLeads" },
  { href: "/bookings", icon: CalendarRange, label: "Bookings", permission: "viewLeads" },
  { href: "/settings/business", icon: Settings2, label: "Settings", permission: "manageBusinessSettings" },
  { href: "/settings/faq", icon: BookOpen, label: "FAQs", permission: "manageKnowledge" },
  { href: "/settings/playground", icon: BrainCircuit, label: "AI test", permission: "manageKnowledge" },
  { href: "/automations", icon: Workflow, label: "Flows", permission: "manageAutomations" },
] satisfies Array<{ href: string; icon: typeof LayoutDashboard; label: string; permission: Permission }>;

export function MobileNav({ role, operationsAdmin }: { role: OrganizationRole; operationsAdmin: boolean }) {
  const pathname = usePathname();
  if (pathname.startsWith("/automations/")) return null;

  return (
    <div className="relative z-20 mt-6 max-w-full overflow-hidden lg:hidden">
      <nav aria-label="Mobile navigation" className="flex snap-x gap-1.5 overflow-x-auto rounded-2xl border border-border/70 bg-white/95 p-2 shadow-lg backdrop-blur [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {[...items.filter((item) => hasPermission(role, item.permission)), ...(operationsAdmin ? [{ href: "/operations", label: "Ops", icon: ShieldCheck, permission: "viewAnalytics" as const }] : [])].map((item) => {
          const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium",
                "min-w-[54px] max-w-[62px] shrink-0 snap-start",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary",
              )}
            >
              <item.icon className="size-4" />
              <span className="max-w-full truncate text-[9px] leading-3">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
