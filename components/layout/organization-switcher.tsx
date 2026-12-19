"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";

import { Select } from "@/components/ui/select";

type OrganizationOption = {
  organizationId: string;
  role: "OWNER" | "ADMIN" | "AGENT";
  name: string;
};

export function OrganizationSwitcher() {
  const { data: session, update } = useSession();
  const router = useRouter();
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/organizations")
      .then((response) => (response.ok ? response.json() : []))
      .then((data: OrganizationOption[]) => {
        if (active) setOrganizations(data);
      })
      .catch(() => {
        if (active) setOrganizations([]);
      });
    return () => {
      active = false;
    };
  }, []);

  if (organizations.length < 2 || !session?.user?.organizationId) return null;

  async function switchOrganization(organizationId: string) {
    if (!organizationId || organizationId === session?.user?.organizationId) return;
    setPending(true);
    try {
      const refreshed = await update({ organizationId });
      if (refreshed?.user?.organizationId === organizationId) router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <label className="mt-3 block space-y-1.5 text-xs font-medium text-muted-foreground">
      <span>Switch organization</span>
      <Select
        aria-label="Switch organization"
        value={session.user.organizationId}
        disabled={pending}
        onChange={(event) => void switchOrganization(event.target.value)}
      >
        {organizations.map((organization) => (
          <option key={organization.organizationId} value={organization.organizationId}>
            {organization.name} · {organization.role.toLowerCase()}
          </option>
        ))}
      </Select>
    </label>
  );
}
