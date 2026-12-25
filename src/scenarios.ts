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

export const demoScenarios: Scenario[] = [
  {
    id: "control",
    title: "Control fork (no fault)",
    fault: "true",
    invariants: [
      { name: "ledger-file-present", command: "test -f /tmp/shop-ledger.txt" },
      { name: "balance-nonnegative", command: "awk '{s+=$1} END {exit !(s>=0)}' /tmp/shop-ledger.txt" },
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
];
