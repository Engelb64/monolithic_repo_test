import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

describe("dependency guardrail: send", () => {
  it("pnpm-lock.yaml must not contain unpatched/duplicate send versions", () => {
    // packages/test-utils/src/test -> repo root
    const lockPath = path.resolve(__dirname, "../../../../pnpm-lock.yaml");
    const lock = fs.readFileSync(lockPath, "utf8");

    // pnpm lockfile v9 contains keys like: "  send@0.19.0:" in packages/snapshots
    const versions = new Set<string>();
    const re = /^\s*send@(\d+\.\d+\.\d+):\s*$/gm;

    for (const match of lock.matchAll(re)) {
      versions.add(match[1]!);
    }

    expect(
      versions.size,
      "send should be present in pnpm-lock.yaml (remove this test if dependency is removed intentionally)",
    ).to.be.greaterThan(0);

    const resolvedVersions = [...versions];
    expect(resolvedVersions).to.have.length(1);

    const version = resolvedVersions[0]!;
    expect(compareSemver(version, "0.19.0")).to.be.greaterThanOrEqual(0);
  });
});
