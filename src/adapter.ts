import { connect, GiB, id, type Client } from "virtax";
import type { VirtaxAdapter } from "./forklab.js";

/** Real adapter over the official Virtax TypeScript SDK (npm `virtax`).
 * Reads VIRTAX_API / VIRTAX_API_KEY from the environment, like `vx`.
 * Against virtax/testing's fake control plane the same code runs with
 * no cluster — that is how the test suite exercises it. */
export class SdkAdapter implements VirtaxAdapter {
  constructor(private client: Client) {}

  static async fromEnv(): Promise<SdkAdapter> {
    return new SdkAdapter(await connect());
  }

  async createIsolatedNetwork(name: string): Promise<string> {
    const net = await this.client.network.create({ name, labels: { forklab: "1" } });
    return net.id;
  }
  async removeNetwork(netId: string): Promise<void> {
    await this.client.network.remove(id.network(netId));
  }

  async bootSource(opts: { name: string; image: string; networkId: string }): Promise<string> {
    const image = await this.client.image.oci(opts.image);
    const arrival = await this.client.machine.create(
      {
        from: image,
        name: opts.name,
        labels: { forklab: "1" },
        cpus: 1,
        memory: GiB(1),
        command: ["sh", "-c", "while true; do sleep 3600; done"],
        devices: [
          this.client.machine.device.net({
            network: id.network(opts.networkId),
            name: "net0",
            egress: false,
          }),
        ],
      },
      { wait: true },
    );
    if (!("arrived" in arrival)) throw new Error("source machine did not arrive running");
    return arrival.arrived.id;
  }

  async exec(machineId: string, shell: string): Promise<{ code: number; output: string }> {
    const r = await this.client.machine.exec(id.machine(machineId), ["sh", "-c", shell], { timeout: 60 });
    return { code: r.code, output: new TextDecoder().decode(r.output) + new TextDecoder().decode(r.errors) };
  }

  async capturePoint(machineId: string, name: string): Promise<string> {
    const point = await this.client.machine.capture(
      id.machine(machineId),
      { name, labels: { forklab: "1" } },
      { wait: true },
    );
    return point.id;
  }

  async forkFromPoint(opts: { pointId: string; name: string; networkId: string }): Promise<string> {
    const point = await this.client.point.get(id.point(opts.pointId));
    if (point.kind !== "oci") throw new Error("ForkLab demo forks oci points");
    const resume = await this.client.image.point(point);
    const arrival = await this.client.machine.create(
      {
        from: resume,
        name: opts.name,
        labels: { forklab: "1" },
        devices: [
          this.client.machine.device.net({
            network: id.network(opts.networkId),
            name: "net0",
            egress: false,
          }),
        ],
      },
      { wait: true },
    );
    if (!("arrived" in arrival)) throw new Error("fork did not arrive running");
    // Belt and braces: force egress off on the fork's net device.
    await this.client.machine.setEgress(arrival.arrived.id, "net0", false).catch(() => {});
    return arrival.arrived.id;
  }

  async stopAndRemove(machineId: string): Promise<void> {
    const mid = id.machine(machineId);
    await this.client.machine.stop(mid, { wait: true }).catch(() => {});
    await this.client.machine.remove(mid, { disks: "all" }).catch(() => {});
  }

  async removePoint(pointId: string): Promise<void> {
    await this.client.point.remove(id.point(pointId));
  }

  async close(): Promise<void> { await this.client.close(); }
}
