import { randomBytes } from "node:crypto";
import type { DatabaseTransaction } from "@/lib/database/client";

export class BetaInviteError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 | 409 = 403) {
    super(message);
    this.name = "BetaInviteError";
  }
}

export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase();
}

export async function createBetaInvite(
  tx: DatabaseTransaction,
  input: {
    code?: string;
    maxUses?: number;
    expiresAt?: Date | null;
    createdByUserId?: string | null;
    note?: string | null;
  } = {},
) {
  const code = input.code
    ? normalizeInviteCode(input.code)
    : `BETA-${randomBytes(4).toString("hex").toUpperCase()}`;
  const maxUses = input.maxUses ?? 1;
  if (maxUses < 1) throw new BetaInviteError("maxUses must be at least 1.", 400);

  return tx.betaInviteCode.create({
    data: {
      code,
      maxUses,
      expiresAt: input.expiresAt ?? null,
      createdByUserId: input.createdByUserId ?? null,
      note: input.note ?? null,
    },
  });
}

export async function revokeBetaInvite(
  tx: DatabaseTransaction,
  code: string,
  now = new Date(),
) {
  const normalized = normalizeInviteCode(code);
  return tx.betaInviteCode.updateMany({
    where: { code: normalized, revokedAt: null },
    data: { revokedAt: now },
  });
}

export async function validateAndRedeemBetaInvite(
  tx: DatabaseTransaction,
  input: { code?: string | null; now?: Date },
) {
  const now = input.now ?? new Date();
  const normalized = input.code ? normalizeInviteCode(input.code) : "";
  if (!normalized) {
    throw new BetaInviteError("A valid beta invite code is required for sign-up.", 403);
  }

  const invite = await tx.betaInviteCode.findUnique({
    where: { code: normalized },
  });
  if (!invite) {
    throw new BetaInviteError("Invalid beta invite code.", 403);
  }
  if (invite.revokedAt) {
    throw new BetaInviteError("This beta invite code has been revoked.", 403);
  }
  if (invite.expiresAt && invite.expiresAt <= now) {
    throw new BetaInviteError("This beta invite code has expired.", 403);
  }
  if (invite.usedCount >= invite.maxUses) {
    throw new BetaInviteError("This beta invite code has reached its usage limit.", 409);
  }

  const updated = await tx.betaInviteCode.updateMany({
    where: {
      id: invite.id,
      revokedAt: null,
      usedCount: { lt: invite.maxUses },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    data: { usedCount: { increment: 1 } },
  });

  if (updated.count === 0) {
    throw new BetaInviteError("Beta invite code could not be redeemed.", 409);
  }

  return invite;
}
