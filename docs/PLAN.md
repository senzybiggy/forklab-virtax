# Virtax build plan — ForkLab (deadline 2 Jan 2027 23:59 WAT)

## Verified
- Registered solo, repo starred, public repo senzybiggy/forklab-virtax.
- Engine/scenarios/ledger/CLI/report on official SDK `virtax@0.1.21`.
- Tests 6/6 on `virtax/testing` fake control plane incl. seed-shell
  regression, parallel forks, report formats, gate-blocks.
- **Real cluster spike run #2 PASS** 25 Dec 2026:
  https://github.com/senzybiggy/forklab-virtax/actions/runs/51830925379
  commit 3d45be0, workflow 2m57s, host-spike step 2m38s.
  Run #1 seed `&;` failure fixed + regression-tested.

## Honest blockers / caveats
- Spike host = ephemeral GitHub Actions runner, NOT final own server.
  Persistent server still needed for final demo (rules: own server).
  No card/server decision taken yet; GCP trial is proven route,
  needs Dammy card go-ahead (identity hold only, never upgrade).
- Ingress/public-port promotion unproven (ingress dead in spike env).
  Do not claim traffic switching until proven on persistent server.
- Per-fork cluster timings: CLI prints them every run
  (--markdown/--json); capture them from the server run for README.

## Next
1. Server decision (GCP trial card / other free KVM host).
2. On server: scripts/host-spike.sh, then
   `node dist/src/cli.js demo --parallel --markdown --out report.md`
   and `--json --out report.json`; paste real numbers into README.
3. If ingress works there: port promotion/rollback; else submit
   gate-only with caveat stated.
4. Record ≤3min video per docs/SUBMISSION.md, submit early at
   virtax.dev/hackathon/submit (resubmission allowed, last counts),
   final check before 2 Jan 23:59 WAT. Winners 8 Jan.
