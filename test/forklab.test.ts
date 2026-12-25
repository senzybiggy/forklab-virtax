import { test } from "node:test";
import assert from "node:assert/strict";
import { control } from "virtax/testing";
import { Ledger } from "../src/ledger.js";
import { runRehearsal } from "../src/forklab.js";
import { SdkAdapter } from "../src/adapter.js";
import { demoScenarios } from "../src/scenarios.js";

test("ledger hash chain verifies and detects tampering", () => {
  const l = new Ledger();
  l.add("a", { x: 1 });
  l.add("b", { y: 2 });
  assert.equal(l.verify(), true);
  (l.all()[0].data as Record<string, unknown>).x = 999;
  assert.equal(l.verify(), false);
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
      seedShell: "printf '120 sale\\n' > /tmp/shop-ledger.txt",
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
