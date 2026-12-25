import { writeFile } from "node:fs/promises";
import { runRehearsal } from "./forklab.js";
import { SdkAdapter } from "./adapter.js";
import { demoScenarios, SEED_SHELL } from "./scenarios.js";
import { formatJson, formatMarkdown, reportSummary } from "./report.js";

const HELP = `ForkLab — incident rehearsals on Virtax

Usage: node dist/src/cli.js demo [options]

Options:
  --fake        Run against Virtax's fake control plane (no cluster)
  --parallel    Fork all scenarios concurrently from one point
  --json        Print machine-readable JSON report (full ledger)
  --markdown    Print Markdown report (README/video ready)
  --out <file>  Also write the selected report format to <file>
  --help        This help

Real cluster: set VIRTAX_API and VIRTAX_API_KEY (never commit them).
Exit code: 0 promotable, 2 gate BLOCKED, 1 error.`;

export function parseArgs(argv: string[]) {
  const outIdx = argv.indexOf("--out");
  return {
    help: argv.includes("--help") || argv.includes("-h"),
    fake: argv.includes("--fake"),
    parallel: argv.includes("--parallel"),
    json: argv.includes("--json"),
    markdown: argv.includes("--markdown"),
    out: outIdx >= 0 ? argv[outIdx + 1] : undefined,
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(HELP); return; }
  let closeFake: (() => Promise<void>) | undefined;
  if (args.fake) {
    const { control } = await import("virtax/testing");
    // Fake exec: a tiny shell stand-in so the whole rehearsal loop —
    // boot, seed, capture, fork, fault, invariants, gate — runs with
    // no cluster. Real runs use the identical code path on Virtax.
    const ctl = await control({
      exec: async ({ command }) => {
        const shell = command.join(" ");
        if (shell.includes("wget")) return { code: shell.includes("! wget") ? 0 : 1, output: "", errors: "unreachable" };
        return { code: 0, output: "ok\n" };
      },
    });
    closeFake = () => ctl.close();
    process.env.VIRTAX_API ??= "fake.local";
  }
  const adapter = await SdkAdapter.fromEnv();
  try {
    const report = await runRehearsal(adapter, {
      image: process.env.FORKLAB_IMAGE ?? "docker.io/library/busybox:latest",
      seedShell: SEED_SHELL,
      scenarios: demoScenarios,
      parallel: args.parallel,
    });
    const rendered = args.json ? formatJson(report)
      : args.markdown ? formatMarkdown(report)
      : [
          ...report.verdicts.map((v) =>
            `${v.passed ? "PASS" : "FAIL"}  ${v.scenario.padEnd(16)} fork ${v.forkMs}ms  ` +
            v.checks.map((c) => `${c.ok ? "✓" : "✗"}${c.name}`).join(" ")),
          ``,
          `Capture ${report.captureMs}ms · total ${report.totalMs}ms · ${report.parallel ? "parallel" : "sequential"} forks`,
          `Promotion gate: ${report.promotable ? "PROMOTABLE" : "BLOCKED"} (${reportSummary(report).checksPassed}/${reportSummary(report).checks} invariants)`,
          `Ledger head: ${report.ledgerHead.slice(0, 16)}… valid=${report.ledgerValid} entries=${report.ledger.length}`,
        ].join("\n");
    console.log(rendered);
    if (args.out) await writeFile(args.out, rendered + "\n", "utf8");
    if (!report.promotable) process.exitCode = 2;
  } finally {
    await adapter.close().catch(() => {});
    await closeFake?.();
  }
}

// Only run when executed directly, so tests can import parseArgs.
if (process.argv[1]?.endsWith("cli.js")) {
  main().catch((e) => { console.error(e); process.exitCode = 1; });
}
