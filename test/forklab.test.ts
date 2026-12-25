import { test } from "node:test";
import assert from "node:assert/strict";
import { control } from "virtax/testing";
import { Ledger } from "../src/ledger.js";
import { runRehearsal } from "../src/forklab.js";
import { SdkAdapter } from "../src/adapter.js";
import { demoScenarios, SEED_SHELL } from "../src/scenarios.js";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";

test("ledger hash chain verifies and detects tampering", () => {
  const l = new Ledger();
  l.add("a", { x: 1 });
  l.add("b", { y: 2 });
  assert.equal(l.verify(), true);
  (l.all()[0].data as Record<string, unknown>).x = 999;
  assert.equal(l.verify(), false);
});

test("seed shell is valid sh and actually seeds (regression: &; syntax error)", () => {
  // First host spike died at seed: commands joined with "; " put a ";"
  // right after the backgrounded writer's "&" — `&;` is invalid sh.
  assert.ok(!SEED_SHELL.includes("&;"), "seed must not contain &;");
  const syntax = spawnSync("sh", ["-n"], { input: SEED_SHELL, encoding: "utf8" });
  assert.equal(syntax.status, 0, `sh -n rejected seed: ${syntax.stderr}`);
  // Execute it for real, then clean up the background writer.
  try {
    const run = spawnSync("sh", ["-c", SEED_SHELL], { encoding: "utf8", timeout: 10_000 });
    assert.equal(run.status, 0, `seed exited ${run.status}: ${run.stderr}`);
    assert.ok(run.stdout.includes("seeded"));
    const ledger = readFileSync("/tmp/shop-ledger.txt", "utf8");
    assert.ok(ledger.includes("120 sale") && ledger.includes("-40 refund"));
  } finally {
    spawnSync("pkill", ["-f", "shop-writer.sh"]);
    rmSync("/tmp/shop-ledger.txt", { force: true });
    rmSync("/tmp/shop-writer.sh", { force: true });
  }
});

test("full rehearsal loop on Virtax fake control plane", async () => {
  const execs: string[] = [];
  const ctl = await control({
    exec: async ({ command }) => {
      const shell = command.join(" ");
      execs.push(shell);
      if (shell.includes("wget")) return { code: shell.includes("! wget") ? 0 : 1, errors: "unreachable" };
      return { code: 0, output: "ok\n" };
    },
  });
  process.env.VIRTAX_API = "fake.local";
  const adapter = await SdkAdapter.fromEnv();
  try {
    const report = await runRehearsal(adapter, {
      image: "docker.io/library/busybox:latest",
      seedShell: SEED_SHELL,
      scenarios: demoScenarios,
    });
    assert.equal(report.verdicts.length, demoScenarios.length);
    assert.equal(report.promotable, true);
    assert.equal(report.ledgerValid, true);
    assert.ok(report.point.startsWith("pnt_"));
    assert.ok(execs.some((e) => e.includes("pkill")), "kill-writer fault ran in a fork");
  } finally {
    await adapter.close().catch(() => {});
    await ctl.close();
  }
});

test("promotion gate blocks when an invariant fails", async () => {
  const ctl = await control({
    exec: async ({ command }) => {
      const shell = command.join(" ");
      if (shell.includes("balance") || shell.includes("awk")) return { code: 1, errors: "negative" };
      return { code: 0, output: "ok\n" };
    },
  });
  process.env.VIRTAX_API = "fake.local";
  const adapter = await SdkAdapter.fromEnv();
  try {
    const report = await runRehearsal(adapter, {
      image: "docker.io/library/busybox:latest",
      seedShell: "true",
      scenarios: [demoScenarios[0]],
    });
    assert.equal(report.promotable, false);
    assert.equal(report.verdicts[0].passed, false);
  } finally {
    await adapter.close().catch(() => {});
    await ctl.close();
  }
});

import { formatJson, formatMarkdown, reportSummary } from "../src/report.js";
import { parseArgs } from "../src/cli.js";

test("parallel forks + report formats carry timings and ledger", async () => {
  const ctl = await control({
    exec: async ({ command }) => {
      const shell = command.join(" ");
      if (shell.includes("wget")) return { code: shell.includes("! wget") ? 0 : 1, errors: "unreachable" };
      return { code: 0, output: "ok\n" };
    },
  });
  process.env.VIRTAX_API = "fake.local";
  const adapter = await SdkAdapter.fromEnv();
  try {
    const report = await runRehearsal(adapter, {
      image: "docker.io/library/busybox:latest",
      seedShell: SEED_SHELL,
      scenarios: demoScenarios,
      parallel: true,
    });
    assert.equal(report.parallel, true);
    assert.equal(report.verdicts.length, 5);
    assert.ok(report.captureMs >= 0 && report.totalMs >= report.captureMs);
    assert.ok(report.ledger.length > 20 && report.ledgerValid);
    const s = reportSummary(report);
    assert.equal(s.passed, 5);
    assert.equal(s.checks, 13);
    assert.ok(formatMarkdown(report).includes("PROMOTABLE"));
    const parsed = JSON.parse(formatJson(report));
    assert.equal(parsed.summary.promotable, true);
    assert.equal(parsed.report.ledger.length, report.ledger.length);
    // Memory-resume + migration scenarios are part of the demo set.
    assert.ok(demoScenarios.some((x) => x.id === "schema-migration"));
    assert.ok(demoScenarios[0].invariants.some((i) => i.name === "writer-alive-after-resume"));
  } finally {
    await adapter.close().catch(() => {});
    await ctl.close();
  }
});

test("CLI arg parsing", () => {
  assert.deepEqual(parseArgs(["demo", "--fake", "--parallel", "--json", "--out", "r.json"]),
    { help: false, fake: true, parallel: true, json: true, markdown: false, out: "r.json" });
  assert.equal(parseArgs(["--help"]).help, true);
});
