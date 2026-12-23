"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const items = [
  { href: "/settings/business", label: "Business" },
  { href: "/settings/holidays", label: "Holidays" },
  { href: "/settings/booking", label: "Booking" },
  { href: "/settings/bot", label: "Bot" },
  { href: "/settings/ai-models", label: "AI models" },
  { href: "/settings/whatsapp", label: "WhatsApp" },
  { href: "/settings/templates", label: "Templates" },
  { href: "/settings/faq", label: "FAQ" },
  { href: "/settings/knowledge", label: "Knowledge" },
  { href: "/settings/playground", label: "Test bot" },
  { href: "/settings/ai-usage", label: "AI usage" },
  { href: "/settings/organization", label: "Organization" },
  { href: "/settings/team", label: "Team" },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium transition-colors",
              active ? "bg-primary text-primary-foreground" : "bg-white text-muted-foreground hover:bg-secondary",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
