# ForkLab architecture

```
                 ┌──────────────────────────── Virtax cluster ───────────────────────────┐
                 │                                                                       │
  ForkLab CLI ──▶│  source machine (oci VM) ──capture──▶ point (memory+disks)           │
  (TS SDK)       │        │                                   │                          │
                 │        │ seed state + writer               ├─▶ fork: control          │
                 │        │                                   ├─▶ fork: kill-writer      │
                 │   isolated net, egress=false               ├─▶ fork: disk-pressure    │
                 │                                            └─▶ fork: egress-cut + schema-migration       │
                 │   each fork: own network, egress denied, fault via exec,            │
                 │   invariants via exec, verdict → hash-chained ledger                │
                 └───────────────────────────────────────────────────────────────────────┘
                                        │
                              promotion gate (all pass?)
```

## Virtax primitives used (deep, not decorative)

| Primitive | Use |
|---|---|
| Machine (oci) | Source + forks are real KVM VMs with own kernel |
| Point | Exact mid-flight state incl. running writer process |
| `image.point` + `machine.create(from: resume)` | Fork = resume from point with copied boot disk |
| Network per fork + `egress: false` + `setEgress` | Rehearsal can never reach production/internet |
| `machine.exec` | Fault injection + invariant oracle, no SSH/agent |
| Labels | Every resource tagged `forklab=1` for cleanup/audit |
| (next) Port `point()` | Promotion: route traffic to passing fork; rollback = route back. **Unproven**: ingress was dead in spike env |

## Safety properties

- Source is never faulted; only forks are.
- Forks are network-isolated and egress-denied by construction, then
  re-asserted with `setEgress(false)` after boot.
- Cleanup in `finally`: forks → source → point → networks, disks `all`.
- Ledger is append-only hash chain; `verify()` detects edits.
- No secrets in repo/workflow; API key only via env from `.virtax-state/`.

## Differentiation

Existing visible entry (agent tries risky fixes on copies, keeps the
one that worked, holds external sends) = *agent fix selection*.
ForkLab = *deterministic incident rehearsal + invariant oracle +
promotion gate + audit ledger* for deploys/migrations. Different user,
different verdict mechanism, no LLM, roadmap-aligned with Virtax's
"AI sandboxes / host+guest services / integration points" only in that
it is an app on top — judged on engineering: exact-state forks,
isolation proof, mechanical gate.

## Report + audit
`src/report.ts` renders the same run three ways: terminal verdicts,
Markdown (README/video), JSON (full hash-chained ledger + summary:
capture/fork/total timings, invariant counts). CLI exit codes:
0 promotable, 2 BLOCKED, 1 error — CI can gate a deploy on ForkLab.

## Verified spike
Real single-node cluster PASS 25 Dec 2026, run #2 (2m57s workflow,
2m38s host-spike step): actions/runs/51830925379, commit 3d45be0.
Ephemeral CI host, not the final own-server demo; ingress unproven.
