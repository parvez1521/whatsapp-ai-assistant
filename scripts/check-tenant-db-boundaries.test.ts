import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const guard = path.join(root, "scripts/check-tenant-db-boundaries.mjs");

describe("tenant database boundary guard", () => {
  it("accepts the reviewed repository", () => {
    const output = execFileSync(process.execPath, [guard], { cwd: root, encoding: "utf8" });
    expect(output).toContain("Verified 11 transaction-bound repositories");
    expect(output).toContain("Reviewed global Prisma paths: 10");
  });

  it("rejects an unreviewed global Prisma access", () => {
    const fixture = mkdtempSync(path.join(os.tmpdir(), "tenant-db-guard-"));
    try {
      for (const directory of ["app", "lib", "workers"]) cpSync(path.join(root, directory), path.join(fixture, directory), { recursive: true });
      mkdirSync(path.join(fixture, "lib/services"), { recursive: true });
      writeFileSync(path.join(fixture, "lib/services/unreviewed.ts"), 'import { prisma } from "@/lib/db";\nvoid prisma.business;\n');
      const result = spawnSync(process.execPath, [guard, fixture], { cwd: root, encoding: "utf8" });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("UNREVIEWED global Prisma access: lib/services/unreviewed.ts");
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });
});
