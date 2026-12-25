/** A rehearsal scenario: one fault to inject into a fork, and the
 * invariant commands that must still pass afterwards. Commands run
 * inside the fork via Virtax machine.exec — no SSH, no agent install. */
export interface Scenario {
  id: string;
  title: string;
  /** Shell run inside the fork to inject the fault. Empty = control fork. */
  fault: string;
  /** Shell checks; exit 0 = invariant holds. */
  invariants: { name: string; command: string }[];
}

/** Seed for the source machine: a shop ledger plus a live writer process
 * appending to it, so a captured point carries real running state.
 * Commands are newline-joined, never `;`-joined: the writer line ends in
 * `&` (background), and `&;` is a syntax error in sh — that exact bug
 * failed the first host spike at seed time. The writer runs from a named
 * script so the kill-writer fault's `pkill -f shop-writer` matches it. */
export const SEED_SHELL = [
  "printf '120 sale\\n-40 refund\\n75 sale\\n' > /tmp/shop-ledger.txt",
  "cat > /tmp/shop-writer.sh <<'EOF'",
  "while true; do echo \"1 sale\" >> /tmp/shop-ledger.txt; sleep 5; done",
  "EOF",
  "nohup sh /tmp/shop-writer.sh >/dev/null 2>&1 &",
  "echo seeded",
].join("\n");

export const demoScenarios: Scenario[] = [
  {
    id: "control",
    title: "Control fork (no fault)",
    fault: "true",
    invariants: [
      { name: "ledger-file-present", command: "test -f /tmp/shop-ledger.txt" },
      { name: "balance-nonnegative", command: "awk '{s+=$1} END {exit !(s>=0)}' /tmp/shop-ledger.txt" },
      // Memory-resume proof: writer was running at capture, so a fork
      // resumed from the point must still have it — a cold reboot would not.
      { name: "writer-alive-after-resume", command: "pgrep -f shop-writer >/dev/null" },
    ],
  },
  {
    id: "kill-writer",
    title: "Writer process killed mid-write",
    fault: "pkill -9 -f shop-writer || true; sleep 1; true",
    invariants: [
      { name: "ledger-file-present", command: "test -f /tmp/shop-ledger.txt" },
      { name: "no-torn-lines", command: "awk 'NF!=2 {bad=1} END {exit bad}' /tmp/shop-ledger.txt" },
      { name: "balance-nonnegative", command: "awk '{s+=$1} END {exit !(s>=0)}' /tmp/shop-ledger.txt" },
    ],
  },
  {
    id: "disk-pressure",
    title: "Disk filled to pressure",
    fault: "dd if=/dev/zero of=/tmp/filler bs=1M count=64 2>/dev/null || true; true",
    invariants: [
      { name: "ledger-file-present", command: "test -f /tmp/shop-ledger.txt" },
      { name: "balance-nonnegative", command: "awk '{s+=$1} END {exit !(s>=0)}' /tmp/shop-ledger.txt" },
    ],
  },
  {
    id: "egress-cut",
    title: "Egress denied (network isolation proof)",
    fault: "true", // egress=false is set on the fork's net device by ForkLab
    invariants: [
      { name: "outside-unreachable", command: "! wget -q -T 3 -O- http://example.com >/dev/null 2>&1" },
      { name: "ledger-file-present", command: "test -f /tmp/shop-ledger.txt" },
    ],
  },
  {
    id: "schema-migration",
    title: "Ledger schema migration rehearsed in fork",
    // Add a currency column in the copy only; source schema untouched.
    fault: "awk '{print $1, $2, \"NGN\"}' /tmp/shop-ledger.txt > /tmp/shop-ledger.v2 && mv /tmp/shop-ledger.v2 /tmp/shop-ledger.txt; true",
    invariants: [
      { name: "all-rows-migrated", command: "awk 'NF!=3 || $3!=\"NGN\" {bad=1} END {exit bad}' /tmp/shop-ledger.txt" },
      { name: "balance-preserved", command: "awk '{s+=$1} END {exit !(s>=0)}' /tmp/shop-ledger.txt" },
      { name: "no-torn-lines", command: "awk 'NF!=3 {bad=1} END {exit bad}' /tmp/shop-ledger.txt" },
    ],
  },
];
