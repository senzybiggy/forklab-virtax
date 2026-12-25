# ForkLab submission checklist + video script (≤3 min)

Deadline: **2 Jan 2027 23:59 WAT**. Submit: virtax.dev/hackathon/submit
Public repo + README + video ≤3min. Resubmission allowed, last counts.
Judging: engineering under the hood, not pitch polish.

## Checklist
- [x] Registered solo, GitHub starred boxd-sh/virtax
- [x] Public repo, README states what was built during hackathon
- [x] Real-cluster spike PASS linked in README (run #2, 25 Dec)
- [ ] Persistent own-server run (spike was ephemeral CI — say so)
- [ ] Real per-fork timings pasted from server `--markdown` report
- [ ] Ingress/port promotion proven OR caveat kept, no claim made
- [ ] `npm test` green on submitted commit; demo command in README works
- [ ] Video ≤3:00, shows it running (screen recording fine)
- [ ] Submit early, verify confirmation, final resubmit if improved
- [ ] Join/say hello #virtax-hackathon Discord

## Video script (target 2:45, screen recording, no hype)
0:00-0:20 Problem: "Deploys and migrations ask: if this goes wrong,
does the data survive? ForkLab rehearses the failure first, on exact
copies of the running machine." Show README diagram/table.
0:20-0:50 Boot + seed: run demo on server. Point at source machine,
shop ledger + live writer process. "Writer is running mid-flight."
0:50-1:20 Capture + fork: point captured (memory+disk), 5 forks start
in parallel, each own network, egress denied. Call out fork times
from report. Control fork proves writer-alive-after-resume: "cold
reboot could not do that — the process resumed."
1:20-2:10 Faults: kill-writer, disk-pressure, egress-cut (outside
unreachable), schema-migration. Show invariants ticking per fork.
2:10-2:35 Gate + ledger: PROMOTABLE only if every invariant passes;
show BLOCKED exit code 2 idea / ledger head + valid=true, JSON report.
"Verdict is mechanical, report cannot be quietly edited."
2:35-2:45 Honest close: "Spike PASS linked in README; this run is on
[server]. Ingress promotion is next / not claimed." Repo URL on screen.

## Submission text draft
ForkLab: incident-rehearsal gate on Virtax points. Forks a running
machine (memory+writer intact) into isolated egress-denied copies,
injects deterministic faults (kill writer, disk pressure, egress cut,
schema migration), proves invariants, promotes only if all pass,
hash-chained audit ledger. Built during hackathon: engine, SDK
adapter, scenarios/oracle, ledger, CLI reports, host spike.
Verified real-cluster spike PASS: actions/runs/51830925379.
