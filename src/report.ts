import type { RehearsalReport } from "./forklab.js";

/** Judge-readable report rendering. JSON is the machine/audit form
 * (includes the full hash-chained ledger); Markdown is the paste-into-
 * README / video-overlay form. Neither invents numbers: every value
 * comes from the rehearsal run itself. */
export function reportSummary(r: RehearsalReport) {
  const forks = r.verdicts.map((v) => v.forkMs);
  return {
    promotable: r.promotable,
    scenarios: r.verdicts.length,
    passed: r.verdicts.filter((v) => v.passed).length,
    checks: r.verdicts.reduce((n, v) => n + v.checks.length, 0),
    checksPassed: r.verdicts.reduce((n, v) => n + v.checks.filter((c) => c.ok).length, 0),
    captureMs: r.captureMs,
    forkMsMin: forks.length ? Math.min(...forks) : 0,
    forkMsMax: forks.length ? Math.max(...forks) : 0,
    forkMsAvg: forks.length ? Math.round(forks.reduce((a, b) => a + b, 0) / forks.length) : 0,
    totalMs: r.totalMs,
    parallel: r.parallel,
    ledgerEntries: r.ledger.length,
    ledgerValid: r.ledgerValid,
    ledgerHead: r.ledgerHead,
  };
}

export function formatMarkdown(r: RehearsalReport): string {
  const s = reportSummary(r);
  const rows = r.verdicts.map((v) =>
    `| ${v.passed ? "PASS" : "FAIL"} | ${v.scenario} | ${v.forkMs}ms | ${v.checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.name}`).join("<br>")} |`);
  return [
    `## ForkLab rehearsal report`,
    ``,
    `Started ${r.startedAt} · ${r.parallel ? "parallel" : "sequential"} forks · point capture ${s.captureMs}ms · total ${s.totalMs}ms`,
    ``,
    `| Verdict | Scenario | Fork time | Invariants |`,
    `|---|---|---|---|`,
    ...rows,
    ``,
    `**Promotion gate: ${r.promotable ? "PROMOTABLE" : "BLOCKED"}** — ${s.passed}/${s.scenarios} scenarios, ${s.checksPassed}/${s.checks} invariants.`,
    `Fork time min/avg/max: ${s.forkMsMin}/${s.forkMsAvg}/${s.forkMsMax}ms.`,
    `Ledger: ${s.ledgerEntries} hash-chained entries, valid=${s.ledgerValid}, head \`${s.ledgerHead.slice(0, 16)}…\``,
  ].join("\n");
}

export function formatJson(r: RehearsalReport): string {
  return JSON.stringify({ summary: reportSummary(r), report: r }, null, 2);
}
