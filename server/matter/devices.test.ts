import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { afterAll, describe, expect, it } from "vitest";
import type { LightDescriptor } from "../lighting/model";
import { DeviceHandlers, DeviceState, endpointFactory } from "./devices";
import { matterRuntime } from "./runtime";

const folder = mkdtempSync(join(tmpdir(), "casambi-matter-devices-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const lamp: LightDescriptor = { key: "group:net:7", kind: "group", id: 7, name: "Eiland", dimmable: true, temperature: { minMired: 153, maxMired: 370 }, color: true };
const wallSwitch: LightDescriptor = { key: "switch:uuid-9", kind: "switch", id: 9, name: "Hal", dimmable: false, temperature: null, color: false, buttons: [0] };
const state: DeviceState = { reachable: true, on: true, level: 100, mired: 200, hue: null, saturation: null, colorMode: "temperature" };
const handlers: DeviceHandlers = { onOn: () => undefined, onLevel: () => undefined, onMired: () => undefined, onHueSaturation: () => undefined, onXy: () => undefined };

describe("Matter endpoints", () => {
  // With the real matter.js, but never started, so nothing is announced on the network.
  it("keep their number when a device is closed and added with other features, and lose it when removed", async () => {
    const host = await matterRuntime(folder, "error").create({ id: "casambi-00000000-0000-4000-8000-000000000001", name: "Test", port: 5540, vendorId: 0xfff1, productId: 0x8000, passcode: 20202021, discriminator: 3840 });
    try {
      const aggregator = host.aggregator();
      const factory = endpointFactory(aggregator);
      const number = (id: string) => Array.from(aggregator.parts).find(part => part.id === id)?.number;

      const colour = await factory.add(lamp, state, handlers);
      const button = await factory.add(wallSwitch, state, handlers);
      const [lampNumber, buttonNumber] = [number("group-net-7"), number("switch-uuid-9-b0")];
      expect(lampNumber).toBeDefined();
      expect(buttonNumber).toBeDefined();

      await colour.close();
      expect(number("group-net-7")).toBeUndefined();
      const onOff = await factory.add({ ...lamp, dimmable: false, temperature: null, color: false }, state, handlers);
      expect(number("group-net-7")).toBe(lampNumber);
      await onOff.close();
      const again = await factory.add(lamp, state, handlers);
      expect(number("group-net-7")).toBe(lampNumber);

      await button.close();
      await factory.add({ ...wallSwitch, buttons: [0, 1] }, state, handlers);
      expect(number("switch-uuid-9-b0")).toBe(buttonNumber);

      await again.remove();
      await factory.add(lamp, state, handlers);
      expect(number("group-net-7")).not.toBe(lampNumber);
    } finally { await host.close(); }
  });
});
