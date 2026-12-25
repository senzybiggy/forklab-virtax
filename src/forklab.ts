import { Ledger, type LedgerEntry } from "./ledger.js";
import type { Scenario } from "./scenarios.js";

/** Minimal surface ForkLab needs from Virtax. The real adapter wraps the
 * official `virtax` TypeScript SDK; tests use the SDK's own fake control
 * plane (virtax/testing) through the same adapter. */
export interface VirtaxAdapter {
  createIsolatedNetwork(name: string): Promise<string>;
  removeNetwork(id: string): Promise<void>;
  /** Boot the "production-like" source machine on its own network. */
  bootSource(opts: { name: string; image: string; networkId: string }): Promise<string>;
  exec(machineId: string, shell: string): Promise<{ code: number; output: string }>;
  /** Capture a point (memory+disk snapshot) of the running source. */
  capturePoint(machineId: string, name: string): Promise<string>;
  /** Fork: start a new machine from the point, on an isolated network
   * with egress denied, so a rehearsal can never reach production. */
  forkFromPoint(opts: { pointId: string; name: string; networkId: string }): Promise<string>;
  stopAndRemove(machineId: string): Promise<void>;
  removePoint(pointId: string): Promise<void>;
}

export interface ForkVerdict {
  scenario: string;
  title: string;
  machineId: string;
  forkMs: number;
  passed: boolean;
  checks: { name: string; ok: boolean; code: number }[];
}

export interface RehearsalReport {
  sourceMachine: string;
  point: string;
  startedAt: string;
  captureMs: number;
  totalMs: number;
  parallel: boolean;
  verdicts: ForkVerdict[];
  ledger: readonly LedgerEntry[];
  /** Promotion gate: true only if every fork proved every invariant. */
  promotable: boolean;
  ledgerHead: string;
  ledgerValid: boolean;
}

export async function runRehearsal(
  vx: VirtaxAdapter,
  opts: { image: string; seedShell: string; scenarios: Scenario[]; keepForks?: boolean; parallel?: boolean },
): Promise<RehearsalReport> {
  const startedAt = new Date().toISOString();
  const run0 = Date.now();
  const ledger = new Ledger();
  const nets: string[] = [];
  const forks: string[] = [];
  let source = "";
  let point = "";
  try {
    const srcNet = await vx.createIsolatedNetwork("forklab-source");
    nets.push(srcNet);
    source = await vx.bootSource({ name: "forklab-source", image: opts.image, networkId: srcNet });
    ledger.add("source-booted", { machine: source, image: opts.image });

    const seed = await vx.exec(source, opts.seedShell);
    if (seed.code !== 0) throw new Error(`seed failed (${seed.code}): ${seed.output}`);
    ledger.add("source-seeded", { machine: source });

    const t0 = Date.now();
    point = await vx.capturePoint(source, "forklab-rehearsal-point");
    const captureMs = Date.now() - t0;
    ledger.add("point-captured", { point, captureMs });

    const runScenario = async (sc: Scenario): Promise<ForkVerdict> => {
      const net = await vx.createIsolatedNetwork(`forklab-${sc.id}`);
      nets.push(net);
      const f0 = Date.now();
      const fork = await vx.forkFromPoint({ pointId: point, name: `forklab-${sc.id}`, networkId: net });
      forks.push(fork);
      const forkMs = Date.now() - f0;
      ledger.add("fork-started", { scenario: sc.id, machine: fork, forkMs, egress: "denied" });

      const fault = await vx.exec(fork, sc.fault);
      ledger.add("fault-injected", { scenario: sc.id, code: fault.code });

      const checks = [];
      for (const inv of sc.invariants) {
        const r = await vx.exec(fork, inv.command);
        checks.push({ name: inv.name, ok: r.code === 0, code: r.code });
        ledger.add("invariant", { scenario: sc.id, name: inv.name, ok: r.code === 0 });
      }
      const passed = checks.every((c) => c.ok);
      ledger.add("verdict", { scenario: sc.id, passed });
      return { scenario: sc.id, title: sc.title, machineId: fork, forkMs, passed, checks };
    };
    // Parallel forks share one point: each resumes exact state on its own
    // egress-denied network. Sequential remains available for small hosts.
    const verdicts = opts.parallel
      ? await Promise.all(opts.scenarios.map(runScenario))
      : await opts.scenarios.reduce<Promise<ForkVerdict[]>>(async (acc, sc) => [...await acc, await runScenario(sc)], Promise.resolve([]));

    const promotable = verdicts.every((v) => v.passed);
    ledger.add("promotion-gate", { promotable });
    return { sourceMachine: source, point, startedAt, captureMs, totalMs: Date.now() - run0, parallel: !!opts.parallel, verdicts, ledger: ledger.all(), promotable, ledgerHead: ledger.head(), ledgerValid: ledger.verify() };
  } finally {
    if (!opts.keepForks) {
      for (const f of forks.reverse()) await vx.stopAndRemove(f).catch(() => {});
      if (source) await vx.stopAndRemove(source).catch(() => {});
      if (point) await vx.removePoint(point).catch(() => {});
      for (const n of nets.reverse()) await vx.removeNetwork(n).catch(() => {});
    }
  }
}
