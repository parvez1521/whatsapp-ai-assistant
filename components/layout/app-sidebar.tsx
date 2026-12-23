"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Building2, CalendarRange, LayoutDashboard, MessageSquare, Settings2, Users, BrainCircuit, Database, ChartNoAxesCombined, ShieldCheck, Workflow, Bell, Sparkles, Megaphone } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

import { SignOutButton } from "@/components/layout/sign-out-button";
import { OrganizationSwitcher } from "@/components/layout/organization-switcher";
import { hasPermission, type Permission } from "@/lib/tenant/authorization";
import type { OrganizationRole } from "@/generated/prisma/client";

const navigation = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, permission: "viewAnalytics" },
  { href: "/onboarding", label: "Onboarding", icon: Sparkles, permission: "manageBusinessSettings" },
  { href: "/conversations", label: "Conversations", icon: MessageSquare, permission: "manageConversations" },
  { href: "/notifications", label: "Notifications", icon: Bell, permission: "manageConversations" },
  { href: "/contacts", label: "Contacts", icon: Users, permission: "manageConversations" },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone, permission: "manageConversations" },
  { href: "/leads", label: "Leads", icon: Users, permission: "viewLeads" },
  { href: "/bookings", label: "Bookings", icon: CalendarRange, permission: "viewLeads" },
  { href: "/settings/business", label: "Settings", icon: Settings2, permission: "manageBusinessSettings" },
  { href: "/settings/faq", label: "FAQs", icon: BookOpen, permission: "manageKnowledge" },
  { href: "/settings/knowledge", label: "Knowledge", icon: Database, permission: "manageKnowledge" },
  { href: "/settings/playground", label: "Test bot", icon: BrainCircuit, permission: "manageKnowledge" },
  { href: "/automations", label: "Automations", icon: Workflow, permission: "manageAutomations" },
  { href: "/settings/ai-usage", label: "AI usage", icon: ChartNoAxesCombined, permission: "viewAnalytics" },
] satisfies Array<{ href: string; label: string; icon: typeof LayoutDashboard; permission: Permission }>;

export function AppSidebar({
  businessName,
  category,
  organizationName,
  role,
  operationsAdmin,
}: {
  businessName: string;
  category: string;
  organizationName: string;
  role: OrganizationRole;
  operationsAdmin: boolean;
}) {
  const pathname = usePathname();

  return (
    <div className="space-y-4">
      <Card className="bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(236,247,246,0.92))]">
        <CardContent className="space-y-3 p-5">
          <div className="inline-flex rounded-2xl bg-secondary p-3 text-primary">
            <Building2 className="size-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-primary">Organization</p>
            <h2 className="mt-1 text-lg font-semibold">{organizationName}</h2>
            <p className="text-sm text-muted-foreground">{role.toLowerCase()} · {category}</p>
            <p className="mt-2 text-xs text-muted-foreground">Business: {businessName}</p>
          </div>
          <OrganizationSwitcher />
        </CardContent>
      </Card>

      <Card className="bg-white/85">
        <CardContent className="p-3">
          <nav className="space-y-1">
            {[...navigation.filter((item) => hasPermission(role, item.permission)), ...(operationsAdmin ? [{ href: "/operations", label: "Operations", icon: ShieldCheck, permission: "viewAnalytics" as const }] : [])].map((item) => {
              const isActive =
                pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  <item.icon className="size-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-4 border-t border-border/70 pt-3">
            <SignOutButton />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
