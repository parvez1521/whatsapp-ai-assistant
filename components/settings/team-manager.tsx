"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type Member = {
  id: string;
  role: "OWNER" | "ADMIN" | "AGENT";
  user: { id: string; name: string | null; email: string };
};

export function TeamManager({
  initialMembers,
  currentRole,
}: {
  initialMembers: Member[];
  currentRole: "OWNER" | "ADMIN";
}) {
  const [members, setMembers] = useState(initialMembers);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "AGENT">("AGENT");
  const [busy, setBusy] = useState(false);

  async function request(url: string, method: string, body?: unknown) {
    const response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error ?? "Request failed.");
    return payload;
  }

  async function addMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const member = (await request("/api/organizations/members", "POST", { email, role })) as Member;
      setMembers((current) => [...current, member]);
      setEmail("");
      toast.success("Member added.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to add member.");
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(memberId: string, nextRole: "ADMIN" | "AGENT") {
    setBusy(true);
    try {
      const member = (await request(`/api/organizations/members/${memberId}`, "PATCH", { role: nextRole })) as Member;
      setMembers((current) => current.map((item) => (item.id === member.id ? member : item)));
      toast.success("Member role updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update role.");
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(memberId: string) {
    setBusy(true);
    try {
      await request(`/api/organizations/members/${memberId}`, "DELETE");
      setMembers((current) => current.filter((member) => member.id !== memberId));
      toast.success("Member removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to remove member.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-5">
          <form onSubmit={addMember} className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
            <label className="space-y-1.5 text-sm font-medium">
              Add an existing account
              <Input type="email" value={email} required maxLength={254} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              Role
              <Select value={role} onChange={(event) => setRole(event.target.value as "ADMIN" | "AGENT")}>
                <option value="AGENT">Agent</option>
                {currentRole === "OWNER" && <option value="ADMIN">Admin</option>}
              </Select>
            </label>
            <Button type="submit" disabled={busy || !email.trim()}>
              Add member
            </Button>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">
            Members must already have an account. Admins can add Agents; only Owners can grant Admin access.
          </p>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {members.map((member) => (
          <Card key={member.id}>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold">{member.user.name || member.user.email}</p>
                <p className="text-sm text-muted-foreground">{member.user.email}</p>
              </div>
              <div className="flex items-center gap-2">
                {member.role === "OWNER" ? (
                  <span className="rounded-full bg-secondary px-3 py-2 text-sm font-medium">Owner</span>
                ) : (
                  <>
                    <Select
                      aria-label={`Role for ${member.user.email}`}
                      value={member.role}
                      disabled={busy || (currentRole === "ADMIN" && member.role !== "AGENT")}
                      onChange={(event) => void changeRole(member.id, event.target.value as "ADMIN" | "AGENT")}
                    >
                      <option value="AGENT">Agent</option>
                      {currentRole === "OWNER" && <option value="ADMIN">Admin</option>}
                    </Select>
                    {currentRole === "OWNER" && (
                      <Button type="button" variant="outline" disabled={busy} onClick={() => void removeMember(member.id)}>
                        Remove
                      </Button>
                    )}
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
