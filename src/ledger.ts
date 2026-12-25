import { createHash } from "node:crypto";

/** Append-only, hash-chained rehearsal ledger. Every fork, fault,
 * invariant verdict and promotion decision is one entry; each entry
 * hashes the previous, so a rehearsal report cannot be quietly edited. */
export interface LedgerEntry {
  seq: number;
  at: string;
  kind: string;
  data: Record<string, unknown>;
  prev: string;
  hash: string;
}

export class Ledger {
  private entries: LedgerEntry[] = [];
  private last = "genesis";

  add(kind: string, data: Record<string, unknown>): LedgerEntry {
    const base = { seq: this.entries.length, at: new Date().toISOString(), kind, data, prev: this.last };
    const hash = createHash("sha256").update(JSON.stringify(base)).digest("hex");
    const entry = { ...base, hash };
    this.entries.push(entry);
    this.last = hash;
    return entry;
  }

  all(): readonly LedgerEntry[] { return this.entries; }
  head(): string { return this.last; }

  verify(): boolean {
    let prev = "genesis";
    for (const e of this.entries) {
      if (e.prev !== prev) return false;
      const { hash, ...base } = e;
      if (createHash("sha256").update(JSON.stringify(base)).digest("hex") !== hash) return false;
      prev = hash;
    }
    return true;
  }
}
