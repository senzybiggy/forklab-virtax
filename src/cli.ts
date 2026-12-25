import { runRehearsal } from "./forklab.js";
import { SdkAdapter } from "./adapter.js";
import { demoScenarios, SEED_SHELL } from "./scenarios.js";

async function main(): Promise<void> {
  const fake = process.argv.includes("--fake");
  let closeFake: (() => Promise<void>) | undefined;
  if (fake) {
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
    });
    for (const v of report.verdicts) {
      console.log(`${v.passed ? "PASS" : "FAIL"}  ${v.scenario.padEnd(14)} fork ${v.forkMs}ms  ` +
        v.checks.map((c) => `${c.ok ? "✓" : "✗"}${c.name}`).join(" "));
    }
    console.log(`\nPromotion gate: ${report.promotable ? "PROMOTABLE" : "BLOCKED"}`);
    console.log(`Ledger head: ${report.ledgerHead.slice(0, 16)}… valid=${report.ledgerValid}`);
    if (!report.promotable) process.exitCode = 2;
  } finally {
    await adapter.close().catch(() => {});
    await closeFake?.();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
