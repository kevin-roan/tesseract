import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  composeDown,
  composeLogs,
  composeStatus,
  composeUp,
  findExisting,
  healthFromStatus,
  parseExistingContainer,
  parsePsLines,
  removeAuthKey,
  syncAccountEnv,
  uniqueNetHostname,
} from "./compose";
import { FakeDocker, ok, tempStack, type TempStack } from "./test-support";

let stack: TempStack;
afterEach(() => stack?.cleanup());

function configured(docker: FakeDocker, text: string) {
  stack = tempStack();
  const context = stack.context(docker.deps());
  mkdirSync(dirname(context.envFile), { recursive: true });
  writeFileSync(context.envFile, text);
  return context;
}

describe("status parsing", () => {
  it("reads docker ps lines and health", () => {
    expect(
      parsePsLines("tesseract-tailscale-1\trunning\tUp 9 hours\ttailscale\ntesseract-sandbox-1\trunning\tUp 45 minutes (healthy)\tsandbox\n"),
    ).toEqual([
      { service: "sandbox", container: "tesseract-sandbox-1", state: "running", health: "healthy" },
      { service: "tailscale", container: "tesseract-tailscale-1", state: "running", health: null },
    ]);
    expect(healthFromStatus("Up 3 seconds (health: starting)")).toBe("starting");
    expect(healthFromStatus("Exited (1) 2 minutes ago")).toBeNull();
  });

  it("queries containers by compose project label, configured or not", async () => {
    const docker = new FakeDocker().onRun((args) => (args[0] === "ps" ? ok("tesseract-sandbox-1\texited\tExited (0)\tsandbox\n") : undefined));
    stack = tempStack();
    const status = await composeStatus(stack.context(docker.deps()));
    expect(status).toEqual({
      configured: false,
      project: "tesseract",
      services: [{ service: "sandbox", container: "tesseract-sandbox-1", state: "exited", health: null }],
    });
    expect(docker.calls[0]?.args).toContain("label=com.docker.compose.project=tesseract");
  });
});

describe("compose commands", () => {
  it("up runs compose up --detach and clears TS_AUTHKEY after a tailscale start", async () => {
    const docker = new FakeDocker();
    const context = configured(docker, "TESSERACT_MODE=tailscale\nTS_TAILNET_DOMAIN=t.ts.net\nTS_AUTHKEY=tskey-auth-x\nCUSTOM=1\n");
    const logs: string[] = [];
    docker.onStream((_args, options) => {
      options.onStderr?.("Container started");
      return { code: 0 };
    });
    await composeUp(context, { onLog: (line) => logs.push(line) });
    expect(docker.streams[0]?.args.slice(-2)).toEqual(["up", "--detach"]);
    expect(logs).toEqual(["Container started"]);
    expect(readFileSync(context.envFile, "utf8")).toBe("TESSERACT_MODE=tailscale\nTS_TAILNET_DOMAIN=t.ts.net\nTS_AUTHKEY=\nCUSTOM=1\n");
  });

  it("up starts a first tailscale sandbox without an auth key or domain, with the LocalAPI and loopback files", async () => {
    const docker = new FakeDocker();
    const context = configured(docker, "TESSERACT_MODE=tailscale\nTS_TAILNET_DOMAIN=\nTESSERACT_TAILSCALE_LOCALAPI=1\nTESSERACT_TAILSCALE_PUBLISH=1\n");
    await composeUp(context);
    const up = docker.streams[0]!.args.join(" ");
    expect(up).toContain("compose.tailscale.yml");
    expect(up).toContain("compose.tailscale-local.yml");
    expect(up).toContain("compose.tailscale-api-sidecar.yml");
  });

  it("tesseract-net fetches a sandbox key before the first start, writes it and clears it afterwards", async () => {
    const docker = new FakeDocker().onRun((args) => (args[0] === "volume" ? { code: 1 } : undefined));
    const context = configured(docker, "TESSERACT_MODE=tesseract-net\nTESSERACT_HOSTNAME=box\nTS_AUTHKEY=\nTESSERACT_LOGIN_SERVER=\nCUSTOM=1\n");
    const hostnames: string[] = [];
    const key = { authKey: "hskey-1", loginServer: "https://net.example", magicDnsSuffix: "u1.tesseract.internal", hostname: "box", tags: ["tag:tesseract-sandbox"], expiresAt: "2026-11-08T13:00:00.000Z" };
    let envAtUp = "";
    docker.onStream(() => {
      envAtUp = readFileSync(context.envFile, "utf8");
      return { code: 0 };
    });
    const logs: string[] = [];
    await composeUp({ ...context, tesseractNetKey: async (hostname) => (hostnames.push(hostname), key) }, { onLog: (line) => logs.push(line) });
    // The requested hostname gets a unique suffix so Headscale's given name (the claim audience) equals it.
    expect(hostnames).toHaveLength(1);
    const hostname = hostnames[0] as string;
    expect(hostname).toMatch(/^box-[0-9a-f]{8}$/);
    expect(logs[0]).toBe(`Fetching a Tesseract Network key for ${hostname}`);
    expect(envAtUp).toBe(
      `TESSERACT_MODE=tesseract-net\nTESSERACT_HOSTNAME=${hostname}\nTS_AUTHKEY=hskey-1\nTESSERACT_LOGIN_SERVER=https://net.example\nCUSTOM=1\nTESSERACT_NET_DOMAIN=u1.tesseract.internal\n`,
    );
    expect(docker.streams[0]?.args.join(" ")).toContain("compose.tesseract-net.yml");
    expect(readFileSync(context.envFile, "utf8")).toContain("TS_AUTHKEY=\n");
  });

  it("tesseract-net hostnames get a random suffix once, within 63 characters", () => {
    expect(uniqueNetHostname("tesseract-sandbox", () => "ab12cd34")).toBe("tesseract-sandbox-ab12cd34");
    expect(uniqueNetHostname("tesseract-sandbox-ab12cd34", () => "ffffffff")).toBe("tesseract-sandbox-ab12cd34");
    const long = uniqueNetHostname(`${"a".repeat(53)}-${"b".repeat(9)}`, () => "ab12cd34");
    expect(long).toBe(`${"a".repeat(53)}-ab12cd34`);
    expect(long.length).toBeLessThanOrEqual(63);
  });

  it("tesseract-net reuses the node volume without a key and refuses a first start signed out", async () => {
    const joined = new FakeDocker().onRun((args) => (args[0] === "volume" ? ok("[]") : undefined));
    const context = configured(joined, "TESSERACT_MODE=tesseract-net\nTESSERACT_LOGIN_SERVER=https://net.example\n");
    let asked = false;
    await composeUp({ ...context, tesseractNetKey: async () => ((asked = true), Promise.reject(new Error("no"))) });
    expect(asked).toBe(false);

    const fresh = new FakeDocker().onRun((args) => (args[0] === "volume" ? { code: 1 } : undefined));
    await expect(composeUp(configured(fresh, "TESSERACT_MODE=tesseract-net\n"))).rejects.toThrow(/TESSERACT_LOGIN_SERVER is required/);
  });

  it("tesseract-net writes the signed-in account's claim env before up, and only when it changed", async () => {
    const docker = new FakeDocker().onRun((args) => (args[0] === "volume" ? ok("[]") : undefined));
    const context = configured(docker, "TESSERACT_MODE=tesseract-net\nTESSERACT_LOGIN_SERVER=https://net.example\nTESSERACT_ACCOUNT_ID=\n");
    const keys = { keys: [{ kid: "0123456789abcdef", alg: "EdDSA" as const, publicKey: "A".repeat(43) }] };
    let claim: { accountId: string; accountUrl: string; keys: typeof keys | null } | null = { accountId: "acc1", accountUrl: "https://account.example", keys };
    const signedIn = { ...context, accountClaim: () => claim };
    let envAtUp = "";
    docker.onStream(() => {
      envAtUp = readFileSync(context.envFile, "utf8");
      return { code: 0 };
    });
    await composeUp(signedIn);
    expect(envAtUp).toContain("TESSERACT_ACCOUNT_ID=acc1\n");
    expect(envAtUp).toContain("TESSERACT_ACCOUNT_URL=https://account.example\n");
    expect(envAtUp).toContain(`TESSERACT_ACCOUNT_KEYS='${JSON.stringify(keys)}'\n`);
    expect(await syncAccountEnv(signedIn)).toBe(false);
    claim = { ...claim, keys: null };
    expect(await syncAccountEnv(signedIn)).toBe(true);
    expect(readFileSync(context.envFile, "utf8")).toContain("TESSERACT_ACCOUNT_KEYS=\n");
    claim = null;
    expect(await syncAccountEnv(signedIn)).toBe(false);
    expect(readFileSync(context.envFile, "utf8")).toContain("TESSERACT_ACCOUNT_ID=acc1\n");
    stack.cleanup();
    const local = configured(new FakeDocker(), "TESSERACT_MODE=local\n");
    expect(await syncAccountEnv({ ...local, accountClaim: () => ({ accountId: "acc1", accountUrl: "u", keys: null }) })).toBe(false);
  });

  it("down passes --volumes only when asked and surfaces compose errors", async () => {
    const docker = new FakeDocker();
    const context = configured(docker, "TESSERACT_MODE=local\nTESSERACT_COMPOSE_PROJECT=tesseract-test-c\n");
    await composeDown(context, true);
    expect(docker.streams[0]?.args.slice(-3)).toEqual(["down", "--remove-orphans", "--volumes"]);
    docker.onStream((_args, options) => {
      options.onStderr?.("Error response from daemon: boom");
      return { code: 1 };
    });
    await expect(composeDown(context, false)).rejects.toMatchObject({ code: "unavailable", message: "Error response from daemon: boom" });
  });

  it("logs uses compose when configured and docker logs otherwise", async () => {
    const docker = new FakeDocker().onRun((args) => (args.includes("logs") ? ok("a\nb\n") : undefined));
    const context = configured(docker, "TESSERACT_MODE=local\n");
    expect(await composeLogs(context, 20)).toEqual(["a", "b"]);
    expect(docker.calls[0]?.args).toEqual(expect.arrayContaining(["compose", "logs", "--no-color", "--tail=20"]));

    const bare = new FakeDocker().onRun((args) => (args[0] === "logs" ? ok("c\n") : undefined));
    stack.cleanup();
    stack = tempStack();
    expect(await composeLogs(stack.context(bare.deps()), 5)).toEqual(["c"]);
    expect(bare.calls[0]?.args).toEqual(["logs", "--tail", "5", "tesseract-sandbox-1"]);
  });
});

describe("existing sandbox", () => {
  it("finds the container and image read-only", async () => {
    stack = tempStack();
    const composeFile = join(stack.dir, "compose.yml");
    writeFileSync(composeFile, "services: {}\n");
    const docker = new FakeDocker()
      .onRun((args) => (args[0] === "ps" ? ok("tesseract-sandbox-1\n") : undefined))
      .onRun((args) =>
        args[0] === "inspect"
          ? ok(
              JSON.stringify([
                {
                  State: { Status: "exited" },
                  Config: {
                    Image: "tesseract/sandbox:latest",
                    Labels: { "com.docker.compose.project.config_files": composeFile, "com.docker.compose.project.working_dir": stack.dir },
                  },
                },
              ]),
            )
          : undefined,
      )
      .onRun((args) =>
        args[0] === "image"
          ? ok(JSON.stringify({ Size: 7_300_000_000, Created: "2026-10-01T00:00:00Z", Config: { Labels: { "org.opencontainers.image.version": "0.1.0" } } }))
          : undefined,
      );
    const existing = await findExisting(stack.context(docker.deps()), "tesseract", "tesseract/sandbox:latest");
    expect(existing).toEqual({
      container: { name: "tesseract-sandbox-1", state: "stopped", image: "tesseract/sandbox:latest", configFiles: [composeFile], workingDir: stack.dir },
      image: { ref: "tesseract/sandbox:latest", sizeBytes: 7_300_000_000, version: "0.1.0", createdAt: "2026-10-01T00:00:00Z" },
    });
    expect(docker.calls.every((call) => ["ps", "inspect", "image"].includes(call.args[0] as string))).toBe(true);
  });

  it("hides config files that no longer exist", () => {
    const parsed = parseExistingContainer("x", {
      State: { Status: "running" },
      Config: { Image: "i", Labels: { "com.docker.compose.project.config_files": "/nope/compose.yml" } },
    });
    expect(parsed).toMatchObject({ state: "running", configFiles: null, workingDir: null });
  });

  it("returns nothing when docker has neither", async () => {
    stack = tempStack();
    expect(await findExisting(stack.context(new FakeDocker().deps()), "tesseract", "tesseract/sandbox:latest")).toEqual({ container: null, image: null });
  });
});

describe("removeAuthKey", () => {
  it("is a no-op without a key", async () => {
    stack = tempStack();
    const file = join(stack.dir, ".env");
    writeFileSync(file, "TS_AUTHKEY=\n");
    await removeAuthKey(file);
    expect(readFileSync(file, "utf8")).toBe("TS_AUTHKEY=\n");
  });
});
