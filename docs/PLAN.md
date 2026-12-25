# Virtax build plan — ForkLab (deadline 2 Jan 2027 23:59 WAT)

## Done 25 Dec (local, verified)
- Registered solo (parent agent), repo starred.
- ForkLab engine/scenarios/ledger/CLI on official SDK `virtax@0.1.21`.
- Tests 3/3 on `virtax/testing` fake control plane; `demo:fake` PASS,
  gate PROMOTABLE, ledger valid.
- Host spike script + manual GitHub Actions workflow ready.
- `virtax-install` 0.1.21 downloaded locally; single-node template inspected.

## Blocked / unverified
- No real Virtax cluster yet: Rocky VM has no `/dev/kvm`; M1 Mac cannot host.
- GitHub Actions spike not run: needs public repo push (exact action below).
- Real fork timing, egress proof, DKMS module on Azure kernel: unproven
  until spike runs. Azure/cloud kernel flavour may be refused by installer.
- GCP trial = proven route but needs Dammy card go-ahead (hold only).

## Exact next step (needs parent/Dammy go)
Create **public** GitHub repo `senzybiggy/forklab-virtax`, push this
directory (no `.virtax-state`, no keys — `.gitignore` covers dist/
node_modules/.env; spike state is created only in CI), then manually
dispatch workflow `virtax-host-spike`. Read result:
- PASS → real-cluster rehearsal numbers exist; still get GCP/server for
  final demo ("own server" rule) if card approved.
- FAIL at DKMS/kernel → GCP trial decision same day; engine work continues
  on fake control plane meanwhile (parallel forks, port promotion).

## Then
26–28 Dec: parallel forks, port promotion/rollback, richer scenarios
(migration rehearsal: run schema migration in fork, invariant = row
counts + checksum), README numbers.
29–30 Dec: demo script + ≤3min video on real cluster.
31 Dec–1 Jan: submit early at virtax.dev/hackathon/submit, resubmit allowed.
2 Jan: final check before 23:59 WAT. Winners 8 Jan.
