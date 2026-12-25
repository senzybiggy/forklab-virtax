# ForkLab — incident rehearsals on Virtax

**Fork a running machine. Break the copies. Prove the invariants. Promote only what passes.**

ForkLab is a rehearsal gate for stateful services, built on
[Virtax](https://virtax.dev) points (snapshots with memory), isolated
networks and egress rules. It answers the question every deploy,
migration and incident fix asks: *"if this goes wrong in production,
does the data survive?"* — by rehearsing the failure on exact copies
of the running machine before it can happen for real.

## How it works

1. **Boot** a production-like source machine (OCI image as a KVM VM).
2. **Seed** real state into it (demo: a shop ledger + a live writer process).
3. **Capture a point** — memory, processes and disks at one instant.
4. **Fork** one isolated copy per scenario. Each fork gets its own
   network with **egress denied**, so a rehearsal can never reach
   production, a payment API, or the internet.
5. **Inject faults** inside each fork via `machine.exec` (no SSH, no
   agent): writer killed mid-write, disk filled, egress cut, schema migration, control.
6. **Prove invariants** in each fork: ledger present, no torn lines,
   balance never negative, outside unreachable, writer still alive after
   memory-resume, migrated rows complete.
7. **Promotion gate**: promotable only if *every* fork passes *every*
   invariant. Every step lands in a hash-chained ledger, so the report
   cannot be quietly edited after the fact.

Because a Virtax point carries memory, forks resume with the writer
process *already running* — the rehearsal starts from the exact
mid-flight state, not a cold reboot. That is the part containers and
disk snapshots cannot do.

## Verified on a real Virtax cluster (25 Dec 2026)

Host spike **run #2 PASS** on a real single-node Virtax cluster:
[github.com/senzybiggy/forklab-virtax/actions/runs/51830925379](https://github.com/senzybiggy/forklab-virtax/actions/runs/51830925379)
(commit `3d45be0`, 25 Dec 2026).

- Whole workflow: **2m 57s**; host-spike step (install Virtax
  single-node, DKMS module, boot machines, run ForkLab rehearsal):
  **2m 38s**; unit tests on fake control plane: 5s.
- That run proved: `/dev/kvm` + kernel ≥ 6.17 host checks,
  `virtax-install` single-node install, machine boot, point capture,
  forks with egress denied, fault injection and the promotion gate on
  a real cluster — not only the fake control plane.
- Run #1 failed at seed time (`&;` shell syntax error); fixed with a
  regression test that executes the seed shell for real. That failure
  and fix are in the commit history.

**Honest caveats:** the spike host was an ephemeral GitHub Actions
runner, **not** the final "own server" for the demo — a persistent
server run is still required before submission and is the next step.
Ingress/public-port routing was not proven in the spike (ingress node
was not reachable in that environment), so ForkLab claims no
traffic-promotion result yet; the gate verdict is the product.
Per-fork timings from the spike are printed by the CLI report
(`--markdown`/`--json`) on every run; fake-plane timings in tests are
not cluster numbers and are never presented as such.

## Why this is not another agent sandbox

Agent-sandbox entries fork a machine so an AI can try fixes and keep
the one that worked. ForkLab is the opposite direction: **deterministic
fault rehearsal with an invariant oracle and a promotion gate** — chaos
engineering with exact-state copies, for deploys/migrations/incident
fixes, with an auditable ledger. No LLM in the loop; the verdict is
mechanical and reproducible.

## Run it

```sh
npm ci
npm test            # full loop against Virtax's fake control plane
npm run demo:fake   # same, as a readable rehearsal report
node dist/src/cli.js demo --fake --parallel --markdown
node dist/src/cli.js demo --fake --json --out report.json
```

On a real Virtax cluster (single-node is enough):

```sh
export VIRTAX_API=<cluster address>        # or https://api.<your domain>
export VIRTAX_API_KEY=<operator api key>   # from .virtax-state/, never commit it
npm run build && node dist/src/cli.js demo
```

No cluster yet? `scripts/host-spike.sh` checks a host (`/dev/kvm`,
kernel ≥ 6.17, passwordless sudo, SSH-to-self), installs Virtax
single-node with `virtax-install`, and runs the rehearsal. The GitHub
Actions workflow `.github/workflows/virtax-spike.yml` runs the same
spike on a free hosted runner (manual dispatch only).

## What is built during the hackathon

Everything in this repo: the rehearsal engine (`src/forklab.ts`), the
official-SDK adapter (`src/adapter.ts`, npm `virtax` 0.1.21), fault
scenarios + invariant oracle (`src/scenarios.ts`), hash-chained ledger
(`src/ledger.ts`), CLI, tests against `virtax/testing`, and the host
spike. Virtax itself and its SDK are third-party (Apache-2.0 SDK).

## Roadmap to submission (2 Jan 2027)

- [x] Engine + scenarios + ledger, tested on fake control plane (6/6)
- [x] Zero-card host spike PASS on real single-node cluster (run #2)
- [x] Parallel forks from one point + Markdown/JSON audit reports
- [x] Schema-migration rehearsal + writer-alive memory-resume proof
- [ ] Persistent own-server run (final demo host; spike was ephemeral)
- [ ] Promotion step: route a public port to the passing fork
      (`client.port.point`), rollback = route back / start from point
      (ingress unproven in spike — do not claim until run on server)
- [ ] ≤3-minute demo video: seed → capture → 5 forks → faults → gate
      (script + checklist: docs/SUBMISSION.md)

## License

MIT (this repo). Virtax SDK: Apache-2.0.
