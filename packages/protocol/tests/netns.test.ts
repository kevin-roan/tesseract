import { describe, expect, test } from "bun:test";
import { NETNS_WATCHDOG, NetnsWatchdog, parseNetnsInspect, sandboxNetnsStale, type NetnsContainer } from "../src/netns";

const SIDECAR_ID = "a".repeat(64);
const SANDBOX_ID = "b".repeat(64);

function sidecar(startedAt = "2026-11-30T10:00:00.000Z", over: Partial<NetnsContainer> = {}): NetnsContainer {
  return { id: SIDECAR_ID, name: "tesseract-tailscale-1", project: "tesseract", service: "tailscale", networkMode: "bridge", startedAt, running: true, ...over };
}

function sandbox(startedAt = "2026-11-30T10:00:02.000Z", over: Partial<NetnsContainer> = {}): NetnsContainer {
  return { id: SANDBOX_ID, name: "tesseract-sandbox-1", project: "tesseract", service: "sandbox", networkMode: `container:${SIDECAR_ID}`, startedAt, running: true, ...over };
}

function raw(container: NetnsContainer) {
  return {
    Id: container.id,
    Name: `/${container.name}`,
    State: { Running: container.running, StartedAt: container.startedAt },
    HostConfig: { NetworkMode: container.networkMode },
    Config: { Labels: { [NETNS_WATCHDOG.projectLabel]: container.project, [NETNS_WATCHDOG.serviceLabel]: container.service } },
  };
}

describe("sandboxNetnsStale", () => {
  test("fresh stack: sidecar started first", () => {
    expect(sandboxNetnsStale(sandbox(), sidecar())).toBe(false);
  });

  test("sidecar restarted alone", () => {
    expect(sandboxNetnsStale(sandbox(), sidecar("2026-11-30T12:00:00.000Z"))).toBe(true);
  });

  test("a few seconds of start skew is tolerated", () => {
    expect(sandboxNetnsStale(sandbox("2026-11-30T10:00:00.000Z"), sidecar("2026-11-30T10:00:04.000Z"))).toBe(false);
  });

  test("ignores stopped containers, other namespaces, other projects and bad timestamps", () => {
    const late = "2026-11-30T12:00:00.000Z";
    expect(sandboxNetnsStale(sandbox(undefined, { running: false }), sidecar(late))).toBe(false);
    expect(sandboxNetnsStale(sandbox(), sidecar(late, { running: false }))).toBe(false);
    expect(sandboxNetnsStale(sandbox(undefined, { networkMode: "bridge" }), sidecar(late))).toBe(false);
    expect(sandboxNetnsStale(sandbox(), sidecar(late, { project: "other" }))).toBe(false);
    expect(sandboxNetnsStale(sandbox(), sidecar(late, { service: "db" }))).toBe(false);
    expect(sandboxNetnsStale(sandbox(""), sidecar(late))).toBe(false);
  });
});

test("parseNetnsInspect reads docker inspect output", () => {
  expect(parseNetnsInspect(JSON.stringify([raw(sandbox())]))).toEqual([sandbox()]);
  expect(parseNetnsInspect("not json")).toEqual([]);
});

function fakeDocker(state: { sandbox: NetnsContainer; sidecar: NetnsContainer }, clock: { now: number }) {
  const calls: string[][] = [];
  const docker = async (args: string[]) => {
    calls.push(args);
    if (args[0] === "ps") return { code: 0, stdout: state.sandbox.running ? `${state.sandbox.id}\n` : "" };
    if (args[0] === "inspect") {
      const found = [state.sandbox, state.sidecar].filter((container) => args.includes(container.id));
      return { code: found.length ? 0 : 1, stdout: JSON.stringify(found.map(raw)) };
    }
    if (args[0] === "restart") {
      state.sandbox = { ...state.sandbox, startedAt: new Date(clock.now).toISOString() };
      return { code: 0, stdout: "" };
    }
    return { code: 1, stdout: "" };
  };
  return { calls, docker };
}

describe("NetnsWatchdog", () => {
  test("restarts only the sandbox, once, and logs it", async () => {
    const clock = { now: Date.parse("2026-11-30T12:00:10.000Z") };
    const state = { sandbox: sandbox(), sidecar: sidecar("2026-11-30T12:00:00.000Z") };
    const { calls, docker } = fakeDocker(state, clock);
    const logs: string[] = [];
    const watchdog = new NetnsWatchdog({ docker, now: () => clock.now, project: () => "tesseract", log: (message) => logs.push(message) });

    const repairs = await watchdog.check();
    expect(repairs).toEqual([{ project: "tesseract", container: "tesseract-sandbox-1", sidecar: "tesseract-tailscale-1", at: clock.now, ok: true }]);
    expect(calls.filter((args) => args[0] === "restart")).toEqual([["restart", SANDBOX_ID]]);
    expect(calls[0]).toContain(`label=${NETNS_WATCHDOG.projectLabel}=tesseract`);
    expect(logs).toHaveLength(1);
    expect(watchdog.last?.container).toBe("tesseract-sandbox-1");

    clock.now += 1_000;
    expect(await watchdog.check()).toEqual([]);
    expect(calls.filter((args) => args[0] === "restart")).toHaveLength(1);
  });

  test("a healthy stack is left alone", async () => {
    const clock = { now: Date.parse("2026-11-30T12:00:00.000Z") };
    const { calls, docker } = fakeDocker({ sandbox: sandbox(), sidecar: sidecar() }, clock);
    expect(await new NetnsWatchdog({ docker, now: () => clock.now }).check()).toEqual([]);
    expect(calls.map((args) => args[0])).toEqual(["ps", "inspect", "inspect"]);
  });

  test("cooldown holds back a second repair when the first did not help", async () => {
    const clock = { now: Date.parse("2026-11-30T12:00:10.000Z") };
    const state = { sandbox: sandbox(), sidecar: sidecar("2026-11-30T12:00:00.000Z") };
    const { calls, docker } = fakeDocker(state, clock);
    const watchdog = new NetnsWatchdog({ docker, now: () => clock.now });
    await watchdog.check();

    const restarts = () => calls.filter((args) => args[0] === "restart").length;
    clock.now += 60_000;
    state.sidecar = { ...state.sidecar, startedAt: new Date(clock.now).toISOString() };
    clock.now += 10_000;
    await watchdog.check();
    expect(restarts()).toBe(1);

    clock.now += NETNS_WATCHDOG.cooldownMs;
    await watchdog.check();
    expect(restarts()).toBe(2);
  });

  test("concurrent checks share one scan", async () => {
    const clock = { now: Date.parse("2026-11-30T12:00:10.000Z") };
    const { calls, docker } = fakeDocker({ sandbox: sandbox(), sidecar: sidecar("2026-11-30T12:00:00.000Z") }, clock);
    const watchdog = new NetnsWatchdog({ docker, now: () => clock.now });
    await Promise.all([watchdog.check(), watchdog.check()]);
    expect(calls.filter((args) => args[0] === "restart")).toHaveLength(1);
  });

  test("docker missing or down: nothing happens", async () => {
    const watchdog = new NetnsWatchdog({ docker: async () => ({ code: null, stdout: "" }) });
    expect(await watchdog.check()).toEqual([]);
  });
});
